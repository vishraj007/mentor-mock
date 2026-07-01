import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { transcribeAudio } from "@/lib/sarvam";
import { synthesizeSpeech } from "@/lib/sarvam";
import { getNextInterviewerTurn, type CoverageState } from "@/lib/orchestrator";
import { TYPE_CONFIG } from "@/lib/interviewPrompts";

export const maxDuration = 60; // Vercel: allow time for STT + LLM + TTS round trip

export async function POST(req: NextRequest) {
  const auth = getAuthUser(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });

  const sessionId = form.get("sessionId");
  if (typeof sessionId !== "string") {
    return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  }

  // Candidate's answer audio. Frontend should split anything over ~25s into
  // multiple chunks client-side (Sarvam's sync STT caps at 30s/request).
  const audioChunks = form.getAll("chunks").filter((v): v is File => v instanceof Blob);
  if (audioChunks.length === 0) {
    return NextResponse.json({ error: "No audio provided" }, { status: 400 });
  }

  const session = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: { turns: { orderBy: { createdAt: "asc" } }, user: true },
  });

  if (!session || session.userId !== auth.userId) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }
  if (session.status === "ENDED") {
    return NextResponse.json({ error: "This session has already ended" }, { status: 409 });
  }

  // 1. Transcribe the candidate's spoken answer.
  let candidateText: string;
  try {
    const transcripts = await Promise.all(
      audioChunks.map((blob) => transcribeAudio(blob))
    );
    candidateText = transcripts.map((t) => t.transcript.trim()).filter(Boolean).join(" ");
  } catch (err) {
    console.error("STT failed:", err);
    return NextResponse.json({ error: "Speech-to-text failed, please try again" }, { status: 502 });
  }

  if (!candidateText) {
    return NextResponse.json(
      { error: "Couldn't hear a clear answer — please try speaking again" },
      { status: 422 }
    );
  }

  // 2. Run the interaction-loop decision: follow up, probe, move on, or close.
  // The candidate turn doesn't need to be persisted before the orchestrator
  // runs — it only needs the transcript text — so save it in parallel with
  // the (much slower) LLM call instead of blocking on it first.
  const coverage = session.coverageState as unknown as CoverageState;
  const tailoredTopics = session.tailoredTopics as string[] | null;
  const allTurns = [...session.turns, { speaker: "CANDIDATE" as const, content: candidateText }];

  const [, orchestratorResult] = await Promise.all([
    prisma.turn.create({
      data: { sessionId: session.id, speaker: "CANDIDATE", content: candidateText },
    }),
    getNextInterviewerTurn({
      type: session.type,
      candidate: {
        name: session.user.name,
        jobRole: session.user.jobRole,
        experienceLevel: session.user.experienceLevel,
        resumeText: session.user.resumeText,
      },
      turns: allTurns,
      coverage,
      tailoredTopics,
    }),
  ]);

  const isClosing = orchestratorResult.decision === "CLOSING";

  // 3. Persist the AI turn + coverage update while synthesizing its audio in
  // parallel — TTS doesn't depend on either DB write completing first.
  const [aiTurn, audioUrl] = await Promise.all([
    prisma.turn.create({
      data: {
        sessionId: session.id,
        speaker: "AI",
        content: orchestratorResult.spoken_response,
        decision: orchestratorResult.decision,
      },
    }),
    synthesizeSpeech(orchestratorResult.spoken_response, {
      speaker: TYPE_CONFIG[session.type].personaVoice,
    }).catch((err) => {
      console.error("TTS failed for AI turn:", err);
      return null;
    }),
    prisma.interviewSession.update({
      where: { id: session.id },
      data: {
        coverageState: {
          topicsCovered: orchestratorResult.updated_coverage.topicsCovered,
          turnCount: orchestratorResult.updated_coverage.turnCount,
          maxTurns: coverage.maxTurns,
        },
        ...(isClosing ? { status: "ENDED", endedAt: new Date() } : {}),
      },
    }),
  ]);

  return NextResponse.json({
    candidateTranscript: candidateText,
    aiTurn: {
      id: aiTurn.id,
      content: orchestratorResult.spoken_response,
      decision: orchestratorResult.decision,
      audioUrl,
    },
    sessionEnded: isClosing,
  });
}
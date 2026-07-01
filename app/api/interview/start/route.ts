import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { TYPE_CONFIG, initialCoverageState, generateTailoredTopics } from "@/lib/interviewPrompts";
import { synthesizeSpeech } from "@/lib/sarvam";
import { InterviewType } from "@prisma/client";

const StartSchema = z.object({
  type: z.nativeEnum(InterviewType),
});

export async function POST(req: NextRequest) {
  const auth = getAuthUser(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = StartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid interview type" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id: auth.userId } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { type } = parsed.data;
  const cfg = TYPE_CONFIG[type];

  const candidateProfile = {
    name: user.name,
    jobRole: user.jobRole,
    experienceLevel: user.experienceLevel,
    resumeText: user.resumeText,
  };

  // Generate this candidate's tailored topic checklist AND a grounded opening
  // question once, up front. The session seed ensures repeated interviews for
  // the same candidate produce different topic sets.
  const sessionSeed = Math.floor(Math.random() * 10000);
  const { topics: tailoredTopics, openingQuestion } = await generateTailoredTopics(
    type,
    candidateProfile,
    sessionSeed
  );

  // Build the full opening: deterministic intro template + tailored first question
  const openingText = `${cfg.introLine(candidateProfile)} ${openingQuestion}`;

  const session = await prisma.interviewSession.create({
    data: {
      userId: user.id,
      type,
      coverageState: initialCoverageState(type),
      tailoredTopics,
    },
  });

  const openingTurn = await prisma.turn.create({
    data: {
      sessionId: session.id,
      speaker: "AI",
      content: openingText,
      decision: "OPENING",
    },
  });

  let audioUrl: string | null = null;
  try {
    audioUrl = await synthesizeSpeech(openingText, { speaker: cfg.personaVoice });
  } catch (err) {
    // Don't fail the whole session start if TTS hiccups — the frontend can
    // still show the text and let the candidate read/continue.
    console.error("TTS failed for opening turn:", err);
  }

  return NextResponse.json({
    sessionId: session.id,
    turn: { id: openingTurn.id, speaker: "AI", content: openingText, audioUrl },
  });
}
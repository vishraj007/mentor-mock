import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { generateFeedbackReport } from "@/lib/feedback";

export async function POST(req: NextRequest) {
  const auth = getAuthUser(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const sessionId = body?.sessionId;
  if (typeof sessionId !== "string") {
    return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  }

  const session = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: { turns: { orderBy: { createdAt: "asc" } }, user: true, feedback: true },
  });

  if (!session || session.userId !== auth.userId) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  // Idempotent: return existing report if one was already generated.
  if (session.feedback) {
    return NextResponse.json({ feedback: session.feedback });
  }

  if (session.turns.filter((t: { speaker: string }) => t.speaker === "CANDIDATE").length === 0) {
    return NextResponse.json(
      { error: "No candidate answers to assess yet" },
      { status: 422 }
    );
  }

  const result = await generateFeedbackReport({
    type: session.type,
    candidate: {
      name: session.user.name,
      jobRole: session.user.jobRole,
      experienceLevel: session.user.experienceLevel,
    },
    turns: session.turns,
    tailoredTopics: session.tailoredTopics as string[] | null,
  });

  let feedback;
  try {
    feedback = await prisma.feedbackReport.create({
      data: {
        sessionId: session.id,
        overallScore: result.overallScore,
        communicationScore: result.communicationScore,
        structureScore: result.structureScore,
        depthScore: result.depthScore,
        strengths: result.strengths,
        weaknesses: result.weaknesses,
        perQuestion: result.perQuestion,
        summary: result.summary,
      },
    });
  } catch (err) {
    // Two concurrent requests (e.g. React Strict Mode double-invoking the
    // effect in dev, or the interview page + feedback page both triggering
    // generation) can both pass the `session.feedback` check above before
    // either commits. The second `create` then hits the unique constraint
    // on sessionId. Instead of erroring, fetch and return the report the
    // other request already created — this endpoint should behave the same
    // whether it created the report or just found one.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const existing = await prisma.feedbackReport.findUnique({
        where: { sessionId: session.id },
      });
      if (existing) {
        feedback = existing;
      } else {
        // Extremely unlikely (constraint violation but no row found on
        // refetch) — surface the original error rather than silently
        // returning nothing.
        throw err;
      }
    } else {
      throw err;
    }
  }

  // Ensure the session is marked ended even if the candidate hit "end" mid-flow.
  if (session.status === "ACTIVE") {
    await prisma.interviewSession.update({
      where: { id: session.id },
      data: { status: "ENDED", endedAt: new Date() },
    });
  }

  return NextResponse.json({ feedback });
}

export async function GET(req: NextRequest) {
  const auth = getAuthUser(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sessionId = req.nextUrl.searchParams.get("sessionId");
  if (!sessionId) return NextResponse.json({ error: "sessionId is required" }, { status: 400 });

  const session = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: { feedback: true },
  });
  if (!session || session.userId !== auth.userId) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  return NextResponse.json({ feedback: session.feedback });
}
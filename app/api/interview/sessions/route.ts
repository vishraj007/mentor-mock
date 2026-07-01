import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = getAuthUser(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sessions = await prisma.interviewSession.findMany({
    where: { userId: auth.userId },
    orderBy: { startedAt: "desc" },
    include: { feedback: { select: { overallScore: true } } },
    take: 20,
  });

  return NextResponse.json({
    sessions: sessions.map((s: (typeof sessions)[number]) => ({
      id: s.id,
      type: s.type,
      status: s.status,
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      overallScore: s.feedback?.overallScore ?? null,
    })),
  });
}

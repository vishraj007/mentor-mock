import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, signToken } from "@/lib/auth";

const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().min(1),
  jobRole: z.string().min(1),
  experienceLevel: z.enum(["Entry", "Mid", "Senior", "Staff+"]),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = SignupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { email, password, name, jobRole, experienceLevel } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, passwordHash, name, jobRole, experienceLevel },
  });

  const token = signToken({ userId: user.id, email: user.email });
  return NextResponse.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, jobRole: user.jobRole, experienceLevel: user.experienceLevel },
  });
}

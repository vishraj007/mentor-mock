import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { extractResumeText } from "@/lib/resume";

export async function GET(req: NextRequest) {
  const auth = getAuthUser(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: { resumeText: true },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  return NextResponse.json({
    hasResume: !!user.resumeText,
    preview: user.resumeText ? user.resumeText.slice(0, 280) : null,
  });
}

export async function POST(req: NextRequest) {
  const auth = getAuthUser(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "File too large — keep it under 5 MB" }, { status: 413 });
  }

  let text: string;
  try {
    text = await extractResumeText(file);
  } catch (err) {
    console.error("Resume extraction failed:", err);
    return NextResponse.json(
      { error: "Couldn't read that file — try a PDF or plain text export" },
      { status: 422 }
    );
  }

  if (!text.trim()) {
    return NextResponse.json({ error: "No readable text found in that file" }, { status: 422 });
  }

  await prisma.user.update({
    where: { id: auth.userId },
    data: { resumeText: text },
  });

  return NextResponse.json({ ok: true, preview: text.slice(0, 280) });
}

export async function DELETE(req: NextRequest) {
  const auth = getAuthUser(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await prisma.user.update({ where: { id: auth.userId }, data: { resumeText: null } });
  return NextResponse.json({ ok: true });
}

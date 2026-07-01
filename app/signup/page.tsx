"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, saveAuth } from "@/lib/api-client";
import { Waveform } from "@/components/Waveform";

const LEVELS = ["Entry", "Mid", "Senior", "Staff+"];

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState<"profile" | "resume">("profile");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    jobRole: "",
    experienceLevel: "Mid",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeStatus, setResumeStatus] = useState<"idle" | "uploading" | "done" | "error">("idle");

  async function onSubmitProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.formErrors?.[0] ?? data.error ?? "Signup failed");
      saveAuth(data.token, data.user);
      setStep("resume");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function uploadResume() {
    if (!resumeFile) return;
    setResumeStatus("uploading");
    setError(null);
    try {
      const body = new FormData();
      body.append("file", resumeFile);
      const res = await apiFetch("/api/resume", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't read that resume");
      setResumeStatus("done");
    } catch (err: any) {
      setError(err.message);
      setResumeStatus("error");
    }
  }

  if (step === "resume") {
    return (
      <main className="min-h-screen flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <Link href="/" className="flex items-center gap-2.5 mb-10 w-fit">
            <Waveform active className="text-amber w-5" />
            <span className="font-display text-base">Interloop</span>
          </Link>

          <h1 className="font-display text-3xl font-semibold mb-2">Add your resume</h1>
          <p className="text-mist2 text-sm mb-8 leading-relaxed">
            Optional, but it makes the interviewer noticeably sharper — it can ask about your
            actual projects instead of generic ones. We only extract the raw text; nothing
            gets scored or shared.
          </p>

          <label className="block rounded-xl border border-dashed border-line2 hover:border-amber/60 transition-colors px-5 py-8 text-center cursor-pointer mb-4">
            <input
              type="file"
              accept=".pdf,.txt,.md"
              className="hidden"
              onChange={(e) => {
                setResumeFile(e.target.files?.[0] ?? null);
                setResumeStatus("idle");
              }}
            />
            <p className="text-sm text-mist">
              {resumeFile ? resumeFile.name : "Click to choose a PDF or text file"}
            </p>
            <p className="text-xs text-mist2 mt-1 font-mono">max 5MB</p>
          </label>

          {error && <p className="text-sm text-rose mb-4">{error}</p>}
          {resumeStatus === "done" && (
            <p className="text-sm text-sage mb-4">Resume added — the interviewer will use it.</p>
          )}

          <div className="flex gap-3">
            <button
              onClick={uploadResume}
              disabled={!resumeFile || resumeStatus === "uploading" || resumeStatus === "done"}
              className="flex-1 rounded bg-amber text-canvas font-medium py-3 hover:bg-amber2 transition-colors disabled:opacity-50"
            >
              {resumeStatus === "uploading" ? "Uploading…" : resumeStatus === "done" ? "Added" : "Upload"}
            </button>
            <button
              onClick={() => router.push("/dashboard")}
              className="px-5 rounded border border-line2 text-mist2 hover:text-mist hover:border-amber/50 transition-colors text-sm"
            >
              {resumeStatus === "done" ? "Continue" : "Skip"}
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-6 py-12">
      <form onSubmit={onSubmitProfile} className="w-full max-w-md">
        <Link href="/" className="flex items-center gap-2.5 mb-10 w-fit">
          <Waveform active className="text-amber w-5" />
          <span className="font-display text-base">Interloop</span>
        </Link>

        <h1 className="font-display text-3xl font-semibold mb-2">Set up your profile</h1>
        <p className="text-mist2 text-sm mb-8">
          Just enough to tailor the interviewer to you.
        </p>

        <div className="space-y-5">
          <div>
            <label className="block text-xs font-mono uppercase tracking-wide text-mist2 mb-1.5">
              Full name
            </label>
            <input
              required
              className="w-full rounded bg-canvas2 border border-line2 px-3.5 py-2.5 text-mist placeholder:text-mist2/50 focus:outline-none focus:border-amber transition-colors"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-mono uppercase tracking-wide text-mist2 mb-1.5">
              Email
            </label>
            <input
              type="email"
              required
              className="w-full rounded bg-canvas2 border border-line2 px-3.5 py-2.5 text-mist focus:outline-none focus:border-amber transition-colors"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-mono uppercase tracking-wide text-mist2 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              className="w-full rounded bg-canvas2 border border-line2 px-3.5 py-2.5 text-mist focus:outline-none focus:border-amber transition-colors"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-mono uppercase tracking-wide text-mist2 mb-1.5">
              Target job role
            </label>
            <input
              required
              placeholder="e.g. Backend Engineer"
              className="w-full rounded bg-canvas2 border border-line2 px-3.5 py-2.5 text-mist placeholder:text-mist2/50 focus:outline-none focus:border-amber transition-colors"
              value={form.jobRole}
              onChange={(e) => setForm({ ...form, jobRole: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-mono uppercase tracking-wide text-mist2 mb-2">
              Experience level
            </label>
            <div className="flex gap-2">
              {LEVELS.map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  onClick={() => setForm({ ...form, experienceLevel: lvl })}
                  className={`px-3.5 py-1.5 rounded text-sm border transition-colors ${
                    form.experienceLevel === lvl
                      ? "bg-amber text-canvas border-amber font-medium"
                      : "border-line2 text-mist2 hover:border-amber/50"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-sm text-rose">{error}</p>}

          <button
            disabled={loading}
            className="w-full rounded bg-amber text-canvas font-medium py-3 hover:bg-amber2 transition-colors disabled:opacity-50"
          >
            {loading ? "Creating account…" : "Continue"}
          </button>

          <p className="text-sm text-center text-mist2">
            Already have an account?{" "}
            <Link href="/login" className="text-amber2 font-medium">
              Log in
            </Link>
          </p>
        </div>
      </form>
    </main>
  );
}


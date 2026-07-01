"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, clearAuth, getUser } from "@/lib/api-client";
import { Waveform } from "@/components/Waveform";
import { Orb3D } from "@/components/Orb3D";

const TYPES = [
  {
    value: "BEHAVIORAL",
    label: "Behavioral",
    blurb: "Communication, STAR structure, self-awareness",
    duration: "~15 min",
    accent: "#d98e3f",
    icon: (
      <path d="M4 5h16v10H8l-4 4V5z" strokeWidth="1.6" strokeLinejoin="round" />
    ),
  },
  {
    value: "TECHNICAL",
    label: "Technical",
    blurb: "Depth of knowledge, problem-solving approach",
    duration: "~20 min",
    accent: "#5fb08c",
    icon: (
      <path d="M9 6 3 12l6 6M15 6l6 6-6 6" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    ),
  },
  {
    value: "SYSTEM_DESIGN",
    label: "System Design",
    blurb: "Architecture thinking, tradeoffs, clarity",
    duration: "~20 min",
    accent: "#9aa0a6",
    icon: (
      <>
        <rect x="4" y="4" width="7" height="7" strokeWidth="1.6" />
        <rect x="13" y="4" width="7" height="7" strokeWidth="1.6" />
        <rect x="8.5" y="13" width="7" height="7" strokeWidth="1.6" />
      </>
    ),
  },
  {
    value: "HR_CULTURE_FIT",
    label: "HR / Culture Fit",
    blurb: "Motivation, values, situational judgment",
    duration: "~12 min",
    accent: "#d9706a",
    icon: (
      <path d="M12 20s-7-4.35-9-8.5C1.4 8 3.2 5 6.5 5c1.7 0 3 .9 3.8 2 .8-1.1 2.1-2 3.8-2C17.4 5 19.2 8 18 11.5 16 15.65 12 20 12 20z" strokeWidth="1.6" strokeLinejoin="round" />
    ),
  },
];

interface SessionRow {
  id: string;
  type: string;
  status: string;
  startedAt: string;
  overallScore: number | null;
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<ReturnType<typeof getUser>>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeStatus, setResumeStatus] = useState<
    "idle" | "uploading" | "done" | "removing" | "error"
  >("idle");
  const [hasResume, setHasResume] = useState(false);
  const [resumePreview, setResumePreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const u = getUser();
    if (!u) {
      router.replace("/login");
      return;
    }
    setUser(u);

    apiFetch("/api/interview/sessions")
      .then((r) => r.json())
      .then((d) => setSessions(d.sessions ?? []))
      .catch(() => {})
      .finally(() => setSessionsLoading(false));

    apiFetch("/api/resume")
      .then((r) => r.json())
      .then((d) => {
        if (d.hasResume) {
          setHasResume(true);
          setResumePreview(d.preview ?? null);
        }
      })
      .catch(() => {});
  }, [router]);

  async function startInterview(type: string) {
    setStarting(type);
    setError(null);
    try {
      const res = await apiFetch("/api/interview/start", {
        method: "POST",
        body: JSON.stringify({ type }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not start interview");
      sessionStorage.setItem(`mip_opening_${data.sessionId}`, JSON.stringify(data.turn));
      router.push(`/interview/${data.sessionId}`);
    } catch (err: any) {
      setError(err.message);
      setStarting(null);
    }
  }

  function handleFileSelect(file: File | null) {
    setResumeFile(file);
    setResumeStatus("idle");
  }

  async function uploadResume() {
    if (!resumeFile) return;
    setResumeStatus("uploading");
    setError(null);
    const body = new FormData();
    body.append("file", resumeFile);
    try {
      const res = await apiFetch("/api/resume", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setHasResume(true);
      setResumePreview(data.preview ?? null);
      setResumeStatus("done");
      setResumeFile(null);
    } catch (err: any) {
      setError(err.message);
      setResumeStatus("error");
    }
  }

  async function removeResume() {
    setResumeStatus("removing");
    await apiFetch("/api/resume", { method: "DELETE" });
    setHasResume(false);
    setResumePreview(null);
    setResumeFile(null);
    setResumeStatus("idle");
  }

  if (!user) return null;

  const activeSessions = sessions.filter((s) => s.status === "ACTIVE");
  const endedSessions = sessions.filter((s) => s.status === "ENDED");
  const typeMeta = (value: string) => TYPES.find((t) => t.value === value);

  return (
    <main className="min-h-screen px-6 py-10 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-12">
        <div className="flex items-center gap-4">
          <Orb3D state="idle" size={44} />
          <div>
            <p className="text-mist2 text-xs font-mono uppercase tracking-wide">
              Welcome back
            </p>
            <h1 className="font-display text-xl font-semibold">{user.name}</h1>
          </div>
        </div>
        <button
          onClick={() => {
            clearAuth();
            router.push("/login");
          }}
          className="text-sm text-mist2 hover:text-mist transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 rounded px-2 py-1"
        >
          Log out
        </button>
      </div>

      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="font-display text-xl font-semibold">Choose your round</h2>
          <p className="text-sm text-mist2 mt-0.5">One type, done properly.</p>
        </div>
        <Waveform active={false} className="text-mist2 w-5" />
      </div>

      {error && (
        <p className="text-sm text-rose mb-4 bg-rose/10 border border-rose/20 rounded px-3 py-2 animate-fade-up">
          {error}
        </p>
      )}

      <div className="grid sm:grid-cols-2 gap-3 mb-10">
        {TYPES.map((t, i) => (
          <button
            key={t.value}
            disabled={starting !== null}
            onClick={() => startInterview(t.value)}
            style={{ animationDelay: `${i * 60}ms` }}
            className="group text-left rounded-xl border border-line2 bg-canvas2 p-5 transition-all disabled:opacity-50 relative overflow-hidden animate-fade-up focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 hover:-translate-y-0.5"
            onMouseEnter={(e) => e.currentTarget.style.setProperty("--accent", t.accent)}
          >
            <div
              className="absolute top-0 left-0 right-0 h-[2px] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300"
              style={{ background: t.accent }}
            />
            <div className="flex items-start justify-between mb-3">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke={t.accent}
                className="opacity-80"
              >
                {t.icon}
              </svg>
              <span className="text-xs text-amber2 opacity-0 group-hover:opacity-100 transition-opacity font-mono">
                {starting === t.value ? "starting…" : "start →"}
              </span>
            </div>
            <h3 className="font-display text-lg mb-1.5">{t.label}</h3>
            <p className="text-sm text-mist2 leading-relaxed mb-3">{t.blurb}</p>
            <span className="text-[11px] font-mono text-mist2/70">{t.duration}</span>
          </button>
        ))}
      </div>

      <div
        className={`rounded-xl border p-5 mb-10 transition-colors ${
          dragOver ? "border-amber/60 bg-amber/5" : "border-line bg-canvas2"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!hasResume) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (hasResume) return;
          const file = e.dataTransfer.files?.[0];
          if (file) handleFileSelect(file);
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-semibold text-sm">Resume context</h3>
            <p className="text-xs text-mist2 mt-0.5">
              {hasResume
                ? "Active — interviewer will use your resume to ask specific questions."
                : "Optional — makes questions specific to your actual background."}
            </p>
          </div>
          <span
            className={`text-xs font-mono px-2 py-0.5 rounded shrink-0 ml-3 ${
              hasResume ? "bg-sage/15 text-sage" : "bg-canvas3 text-mist2"
            }`}
          >
            {hasResume ? "active" : "none"}
          </span>
        </div>

        {hasResume && resumePreview && (
          <p className="text-xs text-mist2 font-mono bg-canvas3 rounded p-3 mb-3 leading-relaxed line-clamp-3">
            {resumePreview}…
          </p>
        )}

        <div className="flex items-center gap-3 flex-wrap">
          {!hasResume && (
            <>
              <label className="flex items-center gap-2 cursor-pointer text-sm text-mist2 hover:text-mist transition-colors">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
                />
                <span className="px-3 py-1.5 rounded border border-dashed border-line2 hover:border-amber/50 transition-colors">
                  {resumeFile ? resumeFile.name : dragOver ? "Drop it here" : "Choose file or drag & drop"}
                </span>
              </label>

              {resumeFile && (
                <button
                  onClick={uploadResume}
                  disabled={resumeStatus === "uploading"}
                  className="px-3 py-1.5 rounded bg-amber text-canvas text-sm font-medium hover:bg-amber2 transition-colors disabled:opacity-50"
                >
                  {resumeStatus === "uploading" ? "Uploading…" : "Upload"}
                </button>
              )}
            </>
          )}

          {hasResume && (
            <button
              onClick={removeResume}
              disabled={resumeStatus === "removing"}
              className="text-xs text-rose/70 hover:text-rose transition-colors"
            >
              {resumeStatus === "removing" ? "Removing…" : "Remove resume"}
            </button>
          )}

          {resumeStatus === "done" && (
            <span className="text-xs text-sage animate-fade-up">Uploaded successfully</span>
          )}
          {resumeStatus === "error" && (
            <span className="text-xs text-rose animate-fade-up">Upload failed — try again</span>
          )}
        </div>
      </div>

      {sessionsLoading ? (
        <div className="space-y-2 mb-8">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-[52px] rounded-lg border border-line bg-canvas2/50 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <>
          {activeSessions.length > 0 && (
            <div className="mb-8">
              <h2 className="font-display text-lg font-semibold mb-3">In progress</h2>
              <div className="space-y-2">
                {activeSessions.map((s) => {
                  const meta = typeMeta(s.type);
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-lg border border-amber/20 bg-amber/5 px-4 py-3 text-sm transition-colors hover:bg-amber/10"
                    >
                      <div className="flex items-center gap-2.5">
                        {meta && (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={meta.accent} className="shrink-0">
                            {meta.icon}
                          </svg>
                        )}
                        <span className="font-medium">{s.type.replace(/_/g, " ")}</span>
                        <span className="text-mist2 font-mono text-xs">
                          · {new Date(s.startedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <a
                        href={`/interview/${s.id}`}
                        className="text-amber2 font-medium hover:text-amber transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 rounded px-1"
                      >
                        Continue →
                      </a>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {endedSessions.length > 0 ? (
            <div>
              <h2 className="font-display text-lg font-semibold mb-3">Past sessions</h2>
              <div className="space-y-2">
                {endedSessions.map((s) => {
                  const meta = typeMeta(s.type);
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-lg border border-line bg-canvas2/50 px-4 py-3 text-sm transition-colors hover:bg-canvas2"
                    >
                      <div className="flex items-center gap-2.5">
                        {meta && (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={meta.accent} className="shrink-0 opacity-70">
                            {meta.icon}
                          </svg>
                        )}
                        <span className="font-medium">{s.type.replace(/_/g, " ")}</span>
                        <span className="text-mist2 font-mono text-xs">
                          · {new Date(s.startedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-4">
                        {s.overallScore !== null && (
                          <span className="font-mono text-xs text-mist2">{s.overallScore}/10</span>
                        )}
                        <a
                          href={`/feedback/${s.id}`}
                          className="text-amber2 font-medium hover:text-amber transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 rounded px-1"
                        >
                          Feedback →
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : activeSessions.length === 0 ? (
            <div className="text-center py-10 border border-dashed border-line rounded-xl">
              <p className="text-sm text-mist2">No sessions yet — pick a round above to start your first one.</p>
            </div>
          ) : null}
        </>
      )}

      <style jsx global>{`
        @keyframes fade-up {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-up {
          animation: fade-up 0.35s ease-out both;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-fade-up { animation: none !important; }
        }
      `}</style>
    </main>
  );
}
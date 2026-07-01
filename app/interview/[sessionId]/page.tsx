"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { Waveform } from "@/components/Waveform";
import { Orb3D } from "@/components/Orb3D";

interface TranscriptEntry {
  speaker: "AI" | "CANDIDATE";
  content: string;
  pending?: boolean;
}

type Status = "idle" | "ai_speaking" | "recording" | "processing";

export default function InterviewPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();

  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ── Load real session state on mount ─────────────────────────── */
  useEffect(() => {
    let cancelled = false;
    apiFetch(`/api/interview/session/${sessionId}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.status === "ENDED") {
          router.replace(`/feedback/${sessionId}`);
          return;
        }
        setTranscript(data.turns);

        const cachedOpening = sessionStorage.getItem(`mip_opening_${sessionId}`);
        if (cachedOpening && data.turns.length === 1) {
          const turn = JSON.parse(cachedOpening);
          playAudio(turn.audioUrl);
        }
        sessionStorage.removeItem(`mip_opening_${sessionId}`);
        setLoading(false);
      })
      .catch(() => {
        setError("Couldn't load this session — try again from the dashboard.");
        setLoading(false);
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  /* ── Audio playback ────────────────────────────────────────────── */
  function playAudio(url: string | null) {
    if (!url) { setStatus("idle"); return; }
    setStatus("ai_speaking");
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => setStatus("idle");
    audio.onerror = () => setStatus("idle");
    audio.play().catch(() => setStatus("idle"));
  }

  /* ── Recording ─────────────────────────────────────────────────── */
  async function startRecording() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = () => { stream.getTracks().forEach((t) => t.stop()); submitAnswer(); };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setStatus("recording");
    } catch {
      setError("Couldn't access your microphone — check browser permissions.");
    }
  }

  function stopRecording() { mediaRecorderRef.current?.stop(); }

  /* ── Submit answer to server ───────────────────────────────────── */
  async function submitAnswer() {
    setStatus("processing");
    const blob = new Blob(chunksRef.current, { type: "audio/webm" });
    if (blob.size === 0) { setStatus("idle"); return; }

    setTranscript((prev) => [...prev, { speaker: "AI", content: "", pending: true }]);

    const form = new FormData();
    form.append("sessionId", sessionId);
    form.append("chunks", blob, "answer.webm");

    try {
      const res = await apiFetch("/api/interview/respond", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");

      setTranscript((prev) => [
        ...prev.filter((e) => !e.pending),
        { speaker: "CANDIDATE", content: data.candidateTranscript },
        { speaker: "AI", content: data.aiTurn.content },
      ]);

      if (data.sessionEnded) {
        setEnded(true);
        playAudio(data.aiTurn.audioUrl);
        setTimeout(() => router.push(`/feedback/${sessionId}`), 4500);
      } else {
        playAudio(data.aiTurn.audioUrl);
      }
    } catch (err: any) {
      setTranscript((prev) => prev.filter((e) => !e.pending));
      setError(err.message);
      setStatus("idle");
    }
  }

  function handleEndClick() {
    if (!confirmEnd) {
      setConfirmEnd(true);
      confirmTimerRef.current = setTimeout(() => setConfirmEnd(false), 3000);
      return;
    }
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    endInterview();
  }

  async function endInterview() {
    audioRef.current?.pause();
    await apiFetch("/api/interview/end", {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    });
    router.push(`/feedback/${sessionId}`);
  }

  /* ── Derived UI state ──────────────────────────────────────────── */
  const orbState: "idle" | "listening" | "speaking" | "thinking" =
    status === "recording" ? "listening"
    : status === "ai_speaking" ? "speaking"
    : status === "processing" ? "thinking"
    : "idle";

  const statusLabel: Record<Status, string> = {
    idle: "your turn — press Speak",
    ai_speaking: "interviewer speaking",
    recording: "listening…",
    processing: "thinking it through…",
  };

  if (loading) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4">
        <Orb3D state="thinking" size={96} />
        <p className="text-mist2 font-mono text-sm">loading session…</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex flex-col max-w-2xl mx-auto px-4 sm:px-6">
      {/* Top bar */}
      <div className="flex items-center justify-between py-4 border-b border-line shrink-0">
        <div className="flex items-center gap-2">
          <Waveform
            active={status === "ai_speaking" || status === "recording"}
            className={`w-5 transition-colors ${
              status === "recording" ? "text-rose"
              : status === "ai_speaking" ? "text-amber"
              : "text-mist2"
            }`}
          />
          <span className="font-mono text-[11px] uppercase tracking-widest text-mist2 transition-opacity">
            {statusLabel[status]}
          </span>
        </div>
        {!ended && (
          <button
            onClick={handleEndClick}
            className={`text-xs transition-colors rounded px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose/50 ${
              confirmEnd
                ? "text-rose bg-rose/10 font-medium"
                : "text-mist2 hover:text-rose"
            }`}
          >
            {confirmEnd ? "Tap again to end" : "End session"}
          </button>
        )}
      </div>

      {/* Transcript scroll area */}
      <div className="relative flex-1 min-h-0">
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 right-0 h-6 bg-gradient-to-b from-canvas to-transparent z-10"
        />
        <div className="h-full overflow-y-auto py-6 space-y-4">
          {transcript.length === 0 && (
            <p className="text-center text-mist2 text-sm mt-12 font-mono">
              Session starting…
            </p>
          )}
          {transcript.map((entry, i) =>
            entry.pending ? (
              <div
                key={`pending-${i}`}
                className="max-w-[80%] rounded-xl px-4 py-3 bg-canvas2 border border-line animate-msg-in"
              >
                <span className="block font-mono text-[10px] uppercase tracking-wide text-mist2 mb-2">
                  Interviewer
                </span>
                <span className="inline-flex gap-1.5">
                  {[0, 1, 2].map((d) => (
                    <span
                      key={d}
                      className="w-1.5 h-1.5 rounded-full bg-amber animate-think-dot"
                      style={{ animationDelay: `${d * 0.16}s` }}
                    />
                  ))}
                </span>
              </div>
            ) : (
              <div
                key={i}
                className={`rounded-xl px-4 py-3 text-sm leading-relaxed animate-msg-in ${
                  entry.speaker === "AI"
                    ? "max-w-[80%] bg-canvas2 border border-line"
                    : "max-w-[80%] bg-amber/10 border border-amber/20 ml-auto"
                }`}
              >
                <span className="block font-mono text-[10px] uppercase tracking-wide opacity-55 mb-1.5">
                  {entry.speaker === "AI" ? "Interviewer" : "You"}
                </span>
                {entry.content}
              </div>
            )
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Controls */}
      {error && (
        <p className="text-sm text-rose text-center mb-2 bg-rose/10 border border-rose/20 rounded px-3 py-2 mx-2 animate-msg-in">
          {error}
        </p>
      )}

      <div className="shrink-0 border-t border-line py-5 flex flex-col items-center gap-3">
        <div className="relative">
          {status === "recording" && (
            <>
              <span className="absolute inset-0 -m-3 rounded-full border border-rose/40 animate-ping-slow" />
              <span className="absolute inset-0 -m-6 rounded-full border border-rose/20 animate-ping-slower" />
            </>
          )}
          <Orb3D state={orbState} size={120} />
        </div>

        {ended ? (
          <p className="text-sm text-mist2 mt-2 animate-msg-in">
            Interview complete — heading to your feedback…
          </p>
        ) : (
          <button
            disabled={status === "ai_speaking" || status === "processing"}
            onClick={status === "recording" ? stopRecording : startRecording}
            className={`relative mt-2 w-[72px] h-[72px] rounded-full flex items-center justify-center text-sm font-semibold transition-all disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${
              status === "recording"
                ? "bg-rose text-canvas rec-ring focus-visible:ring-rose/50 scale-105"
                : "bg-amber text-canvas hover:bg-amber2 hover:scale-105 focus-visible:ring-amber/50"
            }`}
          >
            {status === "recording" ? "Stop" : "Speak"}
          </button>
        )}
      </div>

      <style jsx global>{`
        @keyframes msg-in {
          from { opacity: 0; transform: translateY(8px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .animate-msg-in {
          animation: msg-in 0.3s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @keyframes think-dot {
          0%, 60%, 100% { transform: scale(1); opacity: 0.5; }
          30% { transform: scale(1.4); opacity: 1; }
        }
        .animate-think-dot {
          animation: think-dot 1.1s ease-in-out infinite;
        }
        @keyframes ping-slow {
          0% { transform: scale(1); opacity: 0.6; }
          100% { transform: scale(1.25); opacity: 0; }
        }
        .animate-ping-slow {
          animation: ping-slow 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
        }
        @keyframes ping-slower {
          0% { transform: scale(1); opacity: 0.4; }
          100% { transform: scale(1.35); opacity: 0; }
        }
        .animate-ping-slower {
          animation: ping-slower 1.8s cubic-bezier(0, 0, 0.2, 1) infinite 0.3s;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-msg-in, .animate-think-dot, .animate-ping-slow, .animate-ping-slower {
            animation: none !important;
          }
        }
      `}</style>
    </main>
  );
}
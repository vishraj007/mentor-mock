"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getToken } from "@/lib/api-client";
import { Waveform } from "@/components/Waveform";
import { Orb3D } from "@/components/Orb3D";

const TYPES = [
  { label: "Behavioral", note: "Communication · STAR · self-awareness", accent: "#d98e3f" },
  { label: "Technical", note: "Depth of knowledge · reasoning", accent: "#5fb08c" },
  { label: "System Design", note: "Architecture · tradeoffs", accent: "#9aa0a6" },
  { label: "HR / Culture", note: "Motivation · judgment", accent: "#d9706a" },
];

const DEMO_LINES = [
  { speaker: "Interviewer", text: `"You said the migration went fine — what actually broke along the way?"`, side: "left" },
  { speaker: "You", text: `"Honestly, the cutover script silently dropped null fields, we caught it three hours in..."`, side: "right" },
  { speaker: "Interviewer", text: `"Three hours is a long detection gap. Walk me through how you found it."`, side: "left" },
];

export default function Home() {
  const router = useRouter();
  const [visibleLines, setVisibleLines] = useState(0);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (getToken()) router.replace("/dashboard");
  }, [router]);

  // Plays the demo conversation on a loop: type → reveal → pause → repeat.
  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setVisibleLines(DEMO_LINES.length);
      return;
    }

    let cancelled = false;
    let timeouts: ReturnType<typeof setTimeout>[] = [];

    async function playLoop() {
      while (!cancelled) {
        setVisibleLines(0);
        for (let i = 0; i < DEMO_LINES.length; i++) {
          await sleep(i === 0 ? 600 : 900);
          if (cancelled) return;
          setTyping(true);
          await sleep(1100);
          if (cancelled) return;
          setTyping(false);
          setVisibleLines(i + 1);
        }
        await sleep(3200);
      }
    }

    function sleep(ms: number) {
      return new Promise<void>((resolve) => {
        const t = setTimeout(resolve, ms);
        timeouts.push(t);
      });
    }

    playLoop();
    return () => {
      cancelled = true;
      timeouts.forEach(clearTimeout);
    };
  }, []);

  return (
    <main className="min-h-screen flex flex-col relative overflow-hidden">
      {/* Ambient glow behind the hero — the one deliberate atmospheric touch */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[640px] h-[640px] rounded-full opacity-[0.14] blur-[100px]"
        style={{ background: "radial-gradient(circle, #d98e3f, transparent 70%)" }}
      />

      <header className="relative flex items-center justify-between px-6 sm:px-10 py-7 max-w-6xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <Waveform active className="text-amber w-6" />
          <span className="font-display text-lg tracking-tight">Interloop</span>
        </div>
        <Link
          href="/login"
          className="text-sm text-mist2 hover:text-mist transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 rounded px-2 py-1 -mx-2"
        >
          Log in
        </Link>
      </header>

      <section className="relative flex-1 px-6 sm:px-10 max-w-6xl mx-auto w-full grid lg:grid-cols-[1.15fr_0.85fr] gap-16 items-center py-10">
        <div>
          <span className="font-mono text-xs tracking-[0.18em] uppercase text-amber2">
            Voice-only · no script
          </span>
          <div className="flex items-center gap-6 mt-5 mb-7">
            <div className="relative shrink-0">
              <div
                aria-hidden
                className="absolute inset-0 rounded-full opacity-30 blur-2xl animate-pulse-slow"
                style={{ background: "radial-gradient(circle, #d98e3f, transparent 65%)" }}
              />
              <Orb3D state="speaking" size={84} />
            </div>
            <h1 className="font-display text-[2.5rem] sm:text-5xl leading-[1.05] font-semibold text-balance">
              Say it out loud.
              <br />
              <span className="text-mist2">Let it push back.</span>
            </h1>
          </div>
          <p className="text-mist2 text-lg leading-relaxed max-w-md mb-10">
            Interloop is a voice interviewer that actually listens — it follows up on
            vague answers, presses on weak ones, and closes the round when you've
            said enough. No question bank. No chat box.
          </p>
          <div className="flex flex-wrap gap-4">
            <Link
              href="/signup"
              className="group relative px-7 py-3.5 rounded bg-amber text-canvas font-medium overflow-hidden transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              <span className="absolute inset-0 bg-amber2 translate-y-full group-hover:translate-y-0 transition-transform duration-200 ease-out" />
              <span className="relative">Start an interview</span>
            </Link>
            <Link
              href="/login"
              className="px-7 py-3.5 rounded border border-line2 text-mist hover:border-amber/60 hover:bg-canvas2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50"
            >
              I have an account
            </Link>
          </div>
        </div>

        {/* Signature element: a live-playing conversation, not a static mock */}
        <div className="rounded-xl border border-line bg-canvas2 p-7 relative">
          <div className="flex items-center justify-between mb-6">
            <span className="font-mono text-[11px] uppercase tracking-widest text-mist2">
              Live session
            </span>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-sage animate-pulse" />
              <Waveform active className="text-sage w-5 scale-90" />
            </div>
          </div>

          <div className="space-y-4 min-h-[168px]">
            {DEMO_LINES.slice(0, visibleLines).map((line, i) => (
              <div
                key={i}
                className={`rounded-lg px-4 py-3 text-sm leading-relaxed animate-fade-up ${
                  line.side === "left"
                    ? "bg-canvas3"
                    : "bg-amber/10 border border-amber/20 ml-6"
                }`}
              >
                <span
                  className={`block font-mono text-[10px] uppercase mb-1 ${
                    line.side === "left" ? "text-mist2" : "text-amber2"
                  }`}
                >
                  {line.speaker}
                </span>
                {line.text}
              </div>
            ))}

            {typing && (
              <div className="rounded-lg bg-canvas3 px-4 py-3 inline-flex gap-1 animate-fade-up">
                {[0, 1, 2].map((d) => (
                  <span
                    key={d}
                    className="w-1.5 h-1.5 rounded-full bg-mist2 animate-bounce"
                    style={{ animationDelay: `${d * 0.15}s` }}
                  />
                ))}
              </div>
            )}
          </div>

          <p className="text-xs text-mist2 mt-6 font-mono border-t border-line pt-4">
            decision: <span className="text-rose/80">PROBE</span> — answer skipped how the issue was caught
          </p>
        </div>
      </section>

      <section className="relative border-t border-line px-6 sm:px-10 py-10">
        <div className="max-w-6xl mx-auto grid sm:grid-cols-4 gap-px bg-line rounded-xl overflow-hidden">
          {TYPES.map((t) => (
            <div
              key={t.label}
              className="group bg-canvas px-5 py-6 relative transition-colors hover:bg-canvas2"
            >
              <div
                className="absolute top-0 left-0 right-0 h-[2px] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300"
                style={{ background: t.accent }}
              />
              <p className="font-display text-lg mb-1">{t.label}</p>
              <p className="text-xs text-mist2">{t.note}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="relative text-center text-xs text-mist2/60 pb-8 font-mono">
        built with next.js · groq · sarvam ai
      </footer>

      <style jsx global>{`
        @keyframes fade-up {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-up {
          animation: fade-up 0.35s ease-out both;
        }
        @keyframes pulse-slow {
          0%, 100% { opacity: 0.22; }
          50% { opacity: 0.38; }
        }
        .animate-pulse-slow {
          animation: pulse-slow 3.5s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-fade-up, .animate-pulse-slow, .animate-bounce, .animate-pulse {
            animation: none !important;
          }
        }
      `}</style>
    </main>
  );
}
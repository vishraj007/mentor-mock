"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { Orb3D } from "@/components/Orb3D";

// Prevent Next.js from trying to statically generate this dynamic route
export const dynamic = "force-dynamic";

interface Feedback {
  overallScore: number;
  communicationScore: number;
  structureScore: number;
  depthScore: number;
  strengths: string[];
  weaknesses: string[];
  perQuestion: { question: string; answerSummary: string; assessment: string }[];
  summary: string;
}

function ScoreRing({
  label,
  value,
  size = 80,
  color = "#d98e3f",
}: {
  label: string;
  value: number;
  size?: number;
  color?: string;
}) {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const filled = (value / 10) * circ;

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(236,233,226,0.10)"
          strokeWidth={6}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeDasharray={`${filled} ${circ - filled}`}
          strokeLinecap="round"
          style={{ transition: "stroke-dasharray 0.8s ease" }}
        />
        <text
          x="50%"
          y="50%"
          textAnchor="middle"
          dominantBaseline="middle"
          fill="#ece9e2"
          fontSize={18}
          fontWeight={600}
          style={{ transform: "rotate(90deg)", transformOrigin: "center", fontFamily: "Inter, sans-serif" }}
        >
          {value}
        </text>
      </svg>
      <span className="text-xs text-mist2 font-mono text-center leading-tight">{label}</span>
    </div>
  );
}

const RING_COLORS = ["#d98e3f", "#5fb08c", "#9aa0a6", "#d9706a"];

export default function FeedbackPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/api/interview/feedback", {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Could not generate feedback");
        setFeedback(data.feedback);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [sessionId]);

  if (loading) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-6">
        <Orb3D state="thinking" size={100} />
        <p className="text-mist2 font-mono text-sm">reviewing the full conversation…</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-rose bg-rose/10 border border-rose/20 rounded px-4 py-2 text-sm">
          {error}
        </p>
        <button
          onClick={() => router.push("/dashboard")}
          className="text-amber2 underline text-sm"
        >
          Back to dashboard
        </button>
      </main>
    );
  }

  if (!feedback) return null;

  const scores = [
    { label: "Overall", value: feedback.overallScore },
    { label: "Communication", value: feedback.communicationScore },
    { label: "Structure", value: feedback.structureScore },
    { label: "Depth", value: feedback.depthScore },
  ];

  return (
    <main className="min-h-screen max-w-2xl mx-auto px-6 py-12">
      <button
        onClick={() => router.push("/dashboard")}
        className="text-sm text-mist2 hover:text-mist mb-10 block transition-colors"
      >
        ← Dashboard
      </button>

      {/* Header */}
      <div className="flex items-start gap-5 mb-8">
        <Orb3D state="idle" size={56} />
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-amber2">
            Session complete
          </span>
          <h1 className="font-display text-3xl font-semibold mt-1">Your feedback</h1>
        </div>
      </div>

      <p className="text-mist2 leading-relaxed mb-10 text-[15px]">{feedback.summary}</p>

      {/* Score rings */}
      <div className="flex justify-around bg-canvas2 border border-line rounded-xl py-7 px-4 mb-10">
        {scores.map((s, i) => (
          <ScoreRing
            key={s.label}
            label={s.label}
            value={s.value}
            size={84}
            color={RING_COLORS[i]}
          />
        ))}
      </div>

      {/* Strengths + weaknesses */}
      <div className="grid sm:grid-cols-2 gap-6 mb-12">
        <div>
          <h2 className="font-mono text-xs uppercase tracking-wide text-sage mb-4">
            ✓ Strengths
          </h2>
          <ul className="space-y-3">
            {feedback.strengths.map((s, i) => (
              <li
                key={i}
                className="pl-3 border-l-2 border-sage/40 text-sm text-mist2 leading-relaxed"
              >
                {s}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="font-mono text-xs uppercase tracking-wide text-rose mb-4">
            ✗ Areas to improve
          </h2>
          <ul className="space-y-3">
            {feedback.weaknesses.map((w, i) => (
              <li
                key={i}
                className="pl-3 border-l-2 border-rose/40 text-sm text-mist2 leading-relaxed"
              >
                {w}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Per-question breakdown */}
      <h2 className="font-display text-lg font-semibold mb-4">Question breakdown</h2>
      <div className="space-y-3 mb-16">
        {feedback.perQuestion.map((q, i) => (
          <details
            key={i}
            className="rounded-xl border border-line bg-canvas2 overflow-hidden group"
          >
            <summary className="px-4 py-3.5 text-sm font-medium cursor-pointer list-none flex justify-between items-center hover:bg-canvas3 transition-colors">
              <span>{q.question}</span>
              <span className="text-mist2 text-xs font-mono group-open:rotate-90 transition-transform">
                ›
              </span>
            </summary>
            <div className="px-4 pb-4 pt-1 border-t border-line space-y-2">
              <p className="text-sm text-mist2 leading-relaxed">{q.answerSummary}</p>
              <p className="text-xs font-mono text-amber2">{q.assessment}</p>
            </div>
          </details>
        ))}
      </div>

      <div className="text-center">
        <button
          onClick={() => router.push("/dashboard")}
          className="px-8 py-3 rounded bg-amber text-canvas font-medium hover:bg-amber2 transition-colors"
        >
          Practice another round
        </button>
      </div>
    </main>
  );
}

"use client";

/**
 * Pure-CSS 3D orb — perspective + preserve-3d stacked rings.
 * Keyframes live in globals.css (orb-spin-y, orb-spin-x) because
 * Next.js App Router does not support <style jsx> in client components.
 *
 * `state` drives color + animation speed so the orb communicates
 * interview state, not just decoration:
 *   idle      → grey, slow
 *   listening → red, fast (candidate speaking)
 *   speaking  → amber, medium (AI speaking)
 *   thinking  → sage, medium-slow (LLM processing)
 */
export function Orb3D({
  state = "idle",
  size = 180,
}: {
  state?: "idle" | "listening" | "speaking" | "thinking";
  size?: number;
}) {
  const color: Record<string, string> = {
    idle: "#9aa0a6",
    listening: "#d9706a",
    speaking: "#d98e3f",
    thinking: "#5fb08c",
  };
  const dur: Record<string, number> = {
    idle: 14,
    listening: 3.5,
    speaking: 5,
    thinking: 7,
  };

  const c = color[state];
  const d = dur[state];

  const ring = (i: number) => ({
    position: "absolute" as const,
    inset: 0,
    borderRadius: "50%",
    border: `1.5px solid ${c}55`,
    transform: `rotateX(${i * 60}deg) rotateY(${i * 30}deg)`,
    transformStyle: "preserve-3d" as const,
    animation: `orb-spin-x ${(d * (1 + i * 0.35)).toFixed(1)}s linear infinite`,
  });

  return (
    <div style={{ width: size, height: size, perspective: 600, flexShrink: 0 }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          transformStyle: "preserve-3d",
          animation: `orb-spin-y ${d}s linear infinite`,
        }}
      >
        {/* core glow sphere */}
        <div
          style={{
            position: "absolute",
            inset: "18%",
            borderRadius: "50%",
            background: `radial-gradient(circle at 35% 30%, ${c}cc, ${c}22 60%, transparent 75%)`,
            boxShadow: `0 0 ${Math.round(size * 0.25)}px ${c}44`,
          }}
        />
        {/* three orbit rings */}
        {[0, 1, 2].map((i) => (
          <div key={i} style={ring(i)} />
        ))}
      </div>
    </div>
  );
}

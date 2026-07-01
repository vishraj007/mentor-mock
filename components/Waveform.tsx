export function Waveform({ active, className = "" }: { active: boolean; className?: string }) {
  return (
    <div className={`waveform ${active ? "" : "idle"} ${className}`}>
      {Array.from({ length: 7 }).map((_, i) => (
        <span key={i} className="bar" />
      ))}
    </div>
  );
}

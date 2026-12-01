import { useReducedMotion } from "@/hooks/useReducedMotion";
export function AuroraBackground() {
  const r = useReducedMotion();
  return (
    <div
      className="aurora"
      aria-hidden
      style={r ? { filter: "none" } : undefined}
    >
      <span />
      <span />
      <span />
    </div>
  );
}

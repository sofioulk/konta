import { cn } from "@/utils/cn";
import { useReducedMotion } from "@/hooks/useReducedMotion";
export function SpotlightCard({ className, onMouseMove, ...p }) {
  const reduced = useReducedMotion();
  return (
    <div
      className={cn("glass card spotlight", className)}
      onMouseMove={(e) => {
        if (!reduced) {
          const r = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty("--mx", e.clientX - r.left + "px");
          e.currentTarget.style.setProperty("--my", e.clientY - r.top + "px");
        }
        onMouseMove?.(e);
      }}
      {...p}
    />
  );
}

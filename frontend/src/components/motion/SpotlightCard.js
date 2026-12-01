import { cn } from "@/utils/cn";
export function SpotlightCard({ className, onMouseMove, ...p }) {
  return (
    <div
      className={cn("glass card spotlight", className)}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", e.clientX - r.left + "px");
        e.currentTarget.style.setProperty("--my", e.clientY - r.top + "px");
        onMouseMove?.(e);
      }}
      {...p}
    />
  );
}

import { Button } from "@/components/ui/Button";
import { useReducedMotion } from "@/hooks/useReducedMotion";
export function MagneticButton(p) {
  const reduced = useReducedMotion();
  return (
    <Button
      {...p}
      onMouseMove={(e) => {
        if (reduced || e.currentTarget.disabled) return;
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px,${(e.clientY - r.top - r.height / 2) * 0.25}px)`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "";
      }}
    />
  );
}

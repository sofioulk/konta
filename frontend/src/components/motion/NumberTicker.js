import { useEffect, useState } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
export function NumberTicker({ value, format = (v) => String(v) }) {
  const reduced = useReducedMotion(),
    [shown, setShown] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) {
      return;
    }
    let raf = 0,
      start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / 1400);
      setShown(
        Math.round(
          value * (p >= 1 ? 1 : 1 - Math.exp(-6 * p) * Math.cos(8 * p)),
        ),
      );
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);
  return <>{format(reduced ? value : shown)}</>;
}

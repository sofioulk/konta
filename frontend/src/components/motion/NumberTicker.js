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
      const intermediate = Math.round(value * (1 - Math.exp(-6 * p) * Math.cos(8 * p)));
      setShown(p >= 1 ? value : Math.max(-Number.MAX_SAFE_INTEGER,
        Math.min(Number.MAX_SAFE_INTEGER, intermediate)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);
  return <>
    <span className="number-ticker-screen">{format(reduced ? value : shown)}</span>
    <span className="number-ticker-print" aria-hidden="true">{format(value)}</span>
  </>;
}

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
export function NumberTicker({ value, format = (v) => String(v) }) {
  const reduced = useReducedMotion(),
    [shown, setShown] = useState(reduced ? value : 0),
    displayed = useRef(reduced ? value : 0);
  useEffect(() => {
    if (reduced) {
      displayed.current = value;
      return;
    }
    const from = displayed.current;
    let raf = 0,
      start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / 1400);
      const intermediate = Math.round(from + (value - from) * (1 - (1 - p) ** 3));
      displayed.current = p >= 1 ? value : Math.max(Math.min(from, value),
        Math.min(Math.max(from, value), intermediate));
      setShown(displayed.current);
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

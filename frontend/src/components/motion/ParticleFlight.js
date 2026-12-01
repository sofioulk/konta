/**
 * @typedef {Object} FlightOrigin
 * @property {number} left
 * @property {number} top
 * @property {number} width
 * @property {number} height
 */

import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
/** Trajectoires quadratiques de l’export, rendues en SVG. */
export function ParticleFlight({ origin, count = 170 }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const svg = ref.current;
    if (!svg || reduced) return;
    const tx = innerWidth < 768 ? innerWidth / 2 : 40;
    const ty = innerWidth < 768 ? 30 : 34;
    const colors = [
      "var(--fx-violet)",
      "var(--fx-cyan)",
      "var(--fx-lavender)",
      "var(--white)",
    ];
    const particles = Array.from({ length: count }, (_, i) => {
      const sx = origin.left + Math.random() * origin.width;
      const sy = origin.top + Math.random() * origin.height;
      const dot = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "circle",
      );
      dot.setAttribute("r", String(0.8 + Math.random() * 1.8));
      dot.setAttribute("fill", colors[i % colors.length]);
      svg.append(dot);
      return {
        dot,
        sx,
        sy,
        tx: tx + (Math.random() - 0.5) * 14,
        ty: ty + (Math.random() - 0.5) * 14,
        cx: (sx + tx) / 2 + (Math.random() - 0.5) * 420,
        cy: Math.min(sy, ty) - 60 - Math.random() * 260,
        t: -Math.random() * 0.4,
        speed: 0.016 + Math.random() * 0.012,
      };
    });
    let raf = 0;
    let previous = 0;
    const draw = (now) => {
      const step = previous ? Math.min(3, (now - previous) / (1000 / 60)) : 1;
      previous = now;
      let remaining = false;
      for (const p of particles) {
        p.t += p.speed * step;
        if (p.t >= 1) {
          p.dot.setAttribute("opacity", "0");
          continue;
        }
        remaining = true;
        const e = 1 - (1 - Math.max(0, p.t)) ** 3,
          u = 1 - e;
        p.dot.setAttribute(
          "cx",
          String(u * u * p.sx + 2 * u * e * p.cx + e * e * p.tx),
        );
        p.dot.setAttribute(
          "cy",
          String(u * u * p.sy + 2 * u * e * p.cy + e * e * p.ty),
        );
        p.dot.setAttribute(
          "opacity",
          String(p.t < 0 ? 0.9 : p.t > 0.75 ? (1 - p.t) / 0.25 : 1),
        );
      }
      if (remaining) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      particles.forEach((p) => p.dot.remove());
    };
  }, [origin, count, reduced]);
  return reduced ? null : (
    <svg ref={ref} className="particle-flight" aria-hidden data-noprint />
  );
}

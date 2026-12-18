import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useTheme } from "@/context/ThemeContext";
export function LoginNetwork() {
  const ref = useRef(null),
    reduced = useReducedMotion(),
    { theme } = useTheme();
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    let raf = 0,
      active = true;
    const init = () => {
      if (!active) return;
      const W = cv.clientWidth,
        H = cv.clientHeight,
        dpr = Math.min(2, devicePixelRatio || 1);
      if (!W || !H) return;
      cv.width = W * dpr;
      cv.height = H * dpr;
      const off = document.createElement("canvas");
      off.width = W;
      off.height = H;
      const o = off.getContext("2d"),
        ctx = cv.getContext("2d");
      if (!o || !ctx) return;
      const fs = Math.min(W * 0.21, 180),
        cy = H * 0.42;
      o.font = "700 " + fs + "px Geist, Inter, sans-serif";
      o.textAlign = "center";
      o.textBaseline = "middle";
      o.fillText("KONTA", W / 2, cy);
      const data = o.getImageData(0, 0, W, H).data,
        step = Math.max(4, Math.round(fs / 28)),
        pts = [];
      for (let y = 0; y < H; y += step)
        for (let x = 0; x < W; x += step)
          if (data[(y * W + x) * 4 + 3] > 128)
            pts.push({
              tx: x - W / 2,
              ty: y - cy,
              tz: (Math.random() - 0.5) * 50,
              x: (Math.random() - 0.5) * W * 1.6,
              y: (Math.random() - 0.5) * H * 1.6,
              z: (Math.random() - 0.5) * 500,
              phase: 0,
            });
      for (let i = 0; i < 80; i++) {
        const x = (Math.random() - 0.5) * W * 1.2,
          y = (Math.random() - 0.5) * H * 0.95,
          z = (Math.random() - 0.5) * 300;
        pts.push({
          ambient: true,
          tx: x,
          ty: y,
          tz: z,
          x,
          y,
          z,
          phase: Math.random() * 6,
        });
      }
      if (reduced)
        pts.forEach((p) => {
          p.x = p.tx;
          p.y = p.ty;
          p.z = p.tz;
        });
      const css = getComputedStyle(cv),
        from = css.getPropertyValue("--network-from").split(",").map(Number),
        to = css.getPropertyValue("--network-to").split(",").map(Number);
      const draw = (t) => {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const angle = reduced ? 0 : Math.sin(t * 0.00035) * 0.5,
          ca = Math.cos(angle),
          sa = Math.sin(angle);
        const pr = pts.map((p) => {
          if (!reduced) {
            p.x += (p.tx - p.x) * 0.03;
            p.y += (p.ty - p.y) * 0.03;
            p.z += (p.tz - p.z) * 0.03;
            if (p.ambient) p.y = p.ty + Math.sin(t * 0.0006 + p.phase) * 10;
          }
          const X = p.x * ca - p.z * sa,
            Z = p.x * sa + p.z * ca,
            s = 700 / (700 + Z);
          return {
            x: W / 2 + X * s,
            y: cy + p.y * s,
            s,
            ambient: p.ambient,
            tx: p.tx,
          };
        });
        ctx.globalCompositeOperation =
          theme === "light" ? "source-over" : "lighter";
        ctx.lineWidth = 0.6;
        ctx.strokeStyle = css.getPropertyValue("--network-line");
        ctx.beginPath();
        for (let k = 1; k < pr.length; k++) {
          const a = pr[k - 1],
            b = pr[k];
          if (a.ambient || b.ambient) continue;
          if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < step * step * 3) {
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
        }
        ctx.stroke();
        const amb = pr.filter((p) => p.ambient);
        ctx.strokeStyle = css.getPropertyValue("--network-ambient");
        ctx.beginPath();
        for (let m = 0; m < amb.length; m++)
          for (let n = m + 1; n < amb.length; n++) {
            const a = amb[m],
              b = amb[n];
            if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < 9000) {
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
            }
          }
        ctx.stroke();
        for (const p of pr) {
          const k = Math.max(0, Math.min(1, (p.tx + W * 0.3) / (W * 0.6))),
            rgb = from.map((c, i) => Math.round(c + (to[i] - c) * k));
          ctx.fillStyle =
            "rgba(" + rgb.join(",") + "," + (p.ambient ? 0.4 : 0.95) + ")";
          ctx.beginPath();
          ctx.arc(p.x, p.y, (p.ambient ? 1.1 : 1.55) * p.s, 0, Math.PI * 2);
          ctx.fill();
        }
        if (!reduced && active) raf = requestAnimationFrame(draw);
      };
      cancelAnimationFrame(raf);
      draw(0);
    };
    document.fonts.ready.then(init);
    const observer = new ResizeObserver(init);
    observer.observe(cv);
    return () => {
      active = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [reduced, theme]);
  return <canvas ref={ref} className="login-network" aria-hidden />;
}

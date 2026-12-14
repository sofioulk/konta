import { useEffect, useId, useRef, useState } from "react";
import { formatMoney } from "@/utils/money";
import { formatDate } from "@/utils/dates";
export const smooth = (pts) =>
  pts
    .map((p, i) => {
      if (!i) return "M" + p.join(" ");
      const q = pts[i - 1],
        mx = (q[0] + p[0]) / 2;
      return `C${mx} ${q[1]} ${mx} ${p[1]} ${p[0]} ${p[1]}`;
    })
    .join(" ");
export function Sparkline({ values, color }) {
  const max = Math.max(...values, 1);
  return (
    <svg
      viewBox="0 0 120 32"
      preserveAspectRatio="none"
      className="sparkline"
      aria-hidden
    >
      <path
        d={smooth(
          values.map((v, i) => [
            (i / Math.max(values.length - 1, 1)) * 120,
            28 - (v / max) * 24,
          ]),
        )}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        pathLength="1"
        strokeDasharray="1"
      />
    </svg>
  );
}
export function MovementsChart({ data }) {
  const id = useId(),
    chartRef = useRef(null),
    pointerInside = useRef(false),
    [hover, setHover] = useState(-1),
    max = Math.max(...data.map((d) => d.cumulCentimes), 1),
    daily = Math.max(...data.map((d) => d.jourCentimes), 1),
    points = data.map((d, i) => [
      (i / (data.length - 1)) * 600,
      186 - (d.cumulCentimes / max) * 166,
    ]),
    line = smooth(points),
    h = data[hover],
    dataKey = data.map((d) => `${d.date}:${d.jourCentimes}:${d.cumulCentimes}`).join("|");
  useEffect(() => {
    setHover(document.activeElement === chartRef.current && data.length ? 0 : -1);
  }, [dataKey, data.length]);
  return (
    <>
      <div
        ref={chartRef}
        className="movements-chart"
        role="group"
        tabIndex={0}
        aria-label="Volume cumulé des débits par jour"
        aria-describedby={id + "instructions"}
        onFocus={() => setHover((index) => index < 0 && data.length ? 0 : index)}
        onBlur={() => { if (!pointerInside.current) setHover(-1); }}
        onKeyDown={(e) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key) || !data.length) return;
          e.preventDefault();
          setHover((index) => {
            if (e.key === "Home") return 0;
            if (e.key === "End") return data.length - 1;
            return Math.max(0, Math.min(data.length - 1,
              (index < 0 ? 0 : index) + (e.key === "ArrowRight" ? 1 : -1)));
          });
        }}
        onMouseEnter={() => { pointerInside.current = true; }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHover(
            Math.max(
              0,
              Math.min(
                data.length - 1,
                Math.round(
                  ((e.clientX - r.left) / r.width) * (data.length - 1),
                ),
              ),
            ),
          );
        }}
        onMouseLeave={() => {
          pointerInside.current = false;
          if (document.activeElement !== chartRef.current) setHover(-1);
        }}
      >
        <span className="sr-only" aria-live="polite">
          {h
            ? `${formatDate(h.date)} : débit du jour ${formatMoney(h.jourCentimes)}, débit cumulé ${formatMoney(h.cumulCentimes)}.`
            : ""}
        </span>
        <span id={id + "instructions"} className="sr-only">Utilisez les flèches gauche et droite pour parcourir les jours, ou Début et Fin pour les extrémités.</span>
        <svg
          viewBox="0 0 600 200"
          preserveAspectRatio="none"
          role="img"
          aria-label="Volume cumulé des débits"
        >
          <defs>
            <linearGradient id={id + "area"} x2="0" y2="1">
              <stop stopColor="var(--fx-violet)" stopOpacity=".45" />
              <stop offset="1" stopColor="var(--fx-cyan)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={id + "line"}>
              <stop stopColor="var(--fx-violet)" />
              <stop offset="1" stopColor="var(--fx-cyan)" />
            </linearGradient>
          </defs>
          {[50, 100, 150].map((y) => (
            <line
              key={y}
              x1="0"
              y1={y}
              x2="600"
              y2={y}
              stroke="var(--border)"
            />
          ))}
          {data.map((d, i) => (
            <rect
              key={d.date}
              x={(i / (data.length - 1)) * 600 - 4}
              y={200 - (d.jourCentimes / daily) * 56}
              width="8"
              height={(d.jourCentimes / daily) * 56}
              rx="2"
              fill="var(--violet)"
              opacity=".22"
            />
          ))}
          <path d={line + " L600 200 L0 200 Z"} fill={`url(#${id}area)`} />
          <path
            d={line}
            fill="none"
            stroke={`url(#${id}line)`}
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {h && (
          <div
            className="chart-tip"
            style={{
              left: `${(hover / (data.length - 1)) * 100}%`,
              transform:
                hover > data.length * 0.7
                  ? "translateX(-108%)"
                  : "translateX(8%)",
            }}
          >
            <span className="muted">{formatDate(h.date)}</span>
            <p>
              Cumul des débits <span className="mono">{formatMoney(h.cumulCentimes)}</span>
            </p>
            <p className="muted">
              Débits du jour <span className="mono">{formatMoney(h.jourCentimes)}</span>
            </p>
          </div>
        )}
      </div>
      <div className="chart-ticks">
        {[
          0,
          Math.round(data.length / 4) - 1,
          Math.round(data.length / 2) - 1,
          Math.round((data.length * 3) / 4) - 1,
          data.length - 1,
        ].map((i) => (
          <span key={i}>{formatDate(data[i].date).slice(0, 5)}</span>
        ))}
      </div>
      <small className="muted">Courbe : débits cumulés (de 0 à {formatMoney(data.at(-1)?.cumulCentimes ?? 0)}). Barres : débits du jour (maximum {formatMoney(Math.max(...data.map((d) => d.jourCentimes), 0))}). Échelles indépendantes.</small>
    </>
  );
}

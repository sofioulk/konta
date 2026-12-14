import { useId } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { formatMoney } from "@/utils/money";
export function FlowBeams({ reference, flux }) {
  const id = useId(),
    reduced = useReducedMotion(),
    height = Math.max(flux.deb.length, flux.cre.length) * 76 + 40;
  const y = (i, count) => height / 2 + (i - (count - 1) / 2) * 76;
  return (
    <div className="flow-overlay" role="status">
      <div className="flow-content">
        <header>
          <strong className="mono">{reference}</strong>
          <p>Flux illustratif débit → crédit · {formatMoney(flux.totalCentimes)}</p>
          <small className="muted">Les liaisons n’indiquent pas une affectation entre comptes.</small>
        </header>
        <div
          className="flow-diagram"
          style={{ aspectRatio: "720 / " + height }}
        >
          <svg viewBox={"0 0 720 " + height} aria-hidden>
            <defs>
              <linearGradient
                id={id}
                gradientUnits="userSpaceOnUse"
                x1="200"
                y1="0"
                x2="520"
                y2="0"
              >
                <stop stopColor="var(--fx-violet)" />
                <stop offset="1" stopColor="var(--fx-cyan)" />
              </linearGradient>
            </defs>
            {flux.deb.flatMap((d, i) =>
              flux.cre.map((c, j) => {
                const path =
                    "M200 " +
                    y(i, flux.deb.length) +
                    " C360 " +
                    y(i, flux.deb.length) +
                    " 360 " +
                    y(j, flux.cre.length) +
                    " 520 " +
                    y(j, flux.cre.length),
                  width =
                    2 +
                    (10 * Math.min(d.montantCentimes, c.montantCentimes)) /
                      Math.max(1, flux.totalCentimes);
                return (
                  <g key={d.id + c.id}>
                    <path
                      d={path}
                      fill="none"
                      stroke={"url(#" + id + ")"}
                      strokeWidth={width}
                      opacity=".25"
                      strokeLinecap="round"
                    />
                    <path
                      d={path}
                      fill="none"
                      stroke={"url(#" + id + ")"}
                      strokeWidth={width}
                      strokeLinecap="round"
                      strokeDasharray="70 450"
                      className="flow-beam"
                      style={{
                        animation: reduced
                          ? "none"
                          : `beam 1.1s linear ${(i + j) * 120}ms infinite`,
                      }}
                    />
                  </g>
                );
              }),
            )}
          </svg>
          {["deb", "cre"].flatMap((side) =>
            flux[side].map((n, i) => (
              <div
                key={n.id}
                className={"flow-node " + side}
                style={{
                  left: ((side === "deb" ? 200 : 520) / 720) * 100 + "%",
                  top: (y(i, flux[side].length) / height) * 100 + "%",
                }}
              >
                <strong className="mono">
                  {side === "deb" ? "D" : "C"} {n.numero}
                </strong>
                <span>
                  {n.libelle} · {formatMoney(n.montantCentimes)}
                </span>
              </div>
            )),
          )}
        </div>
        <span className="sr-only">
          Brouillon enregistré.
        </span>
      </div>
    </div>
  );
}

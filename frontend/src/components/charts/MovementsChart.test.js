import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MovementsChart, Sparkline } from "./MovementsChart";
import { mouvementsQuotidiens } from "@/domain/selectors";

const hooks = vi.hoisted(() => ({ cursor: 0, values: [] }));
vi.mock("react", async (original) => ({ ...await original(),
  useId: () => "debits-test", useRef: () => ({ current: null }), useEffect: () => {}, useMemo: (compute) => compute(),
  useState: (initial) => {
    const index = hooks.cursor++;
    if (!(index in hooks.values)) hooks.values[index] = initial;
    return [hooks.values[index], (value) => { hooks.values[index] = typeof value === "function" ? value(hooks.values[index]) : value; }];
  },
}));
const data = mouvementsQuotidiens([5, 20].map((day) => ({ dateEcriture: `2026-12-${String(day).padStart(2, "0")}`,
  lignes: [{ debitCentimes: 123456, creditCentimes: 0 }],
})), "2026-12");
const tree = (series = data) => { hooks.cursor = 0; return MovementsChart({ data: series }); };
const find = (view, predicate) => {
  if (Array.isArray(view)) return view.map((child) => find(child, predicate)).find(Boolean);
  if (!view?.props) return null;
  return predicate(view) ? view : find(view.props.children, predicate);
};
const chart = (view) => find(view, (node) => node.props.className === "movements-chart debits-chart");
const button = (view, label) => find(view, (node) => node.type === "button" && (node.props.children === label || node.props["aria-label"] === label));
beforeEach(() => {
  hooks.values = [];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
});
afterEach(() => { vi.useRealTimers(); });

describe("dashboard debit chart", () => {
  it("defaults to cumulative steps, then shows only bars in daily mode", () => {
    let html = renderToStaticMarkup(tree());
    expect(html).toContain("Volume cumulé des débits · DH");
    expect(button(tree(), "Cumulés").props["aria-pressed"]).toBe(true);
    expect(html).toContain('class="debits-cumulative-line"');
    expect(html).not.toContain('class="debits-daily-bars"');
    expect(html).not.toContain("Échelles indépendantes");
    button(tree(), "Quotidiens").props.onClick();
    html = renderToStaticMarkup(tree());
    expect(html).toContain("Volume quotidien des débits · DH");
    expect(button(tree(), "Quotidiens").props["aria-pressed"]).toBe(true);
    expect(html).toContain('class="debits-daily-bars"');
    expect(html).not.toContain('class="debits-cumulative-line"');
    expect(html).not.toContain('class="debits-future-line"');
  });
  it("exposes full dates, centime precision and recorded future amounts through keyboard controls", () => {
    chart(tree()).props.onFocus();
    chart(tree()).props.onKeyDown({ key: "End", preventDefault() {} });
    let html = renderToStaticMarkup(tree());
    expect(html).toContain("20/12/2026");
    expect(html).toContain("2 469,12 DH");
    expect(html).toContain("1 234,56 DH");
    expect(html).toContain("Écritures à date future déjà validées");
    button(tree(), "Journée précédente").props.onClick();
    html = renderToStaticMarkup(tree());
    expect(html).toContain("15/12/2026");
    expect(html).toContain("0,00 DH");
    chart(tree()).props.onKeyDown({ key: "Escape", preventDefault() {} });
    expect(renderToStaticMarkup(tree())).not.toContain('aria-label="Détail des débits"');
  });
  it("shows daily amounts without a cumulative amount in the daily tooltip", () => {
    button(tree(), "Quotidiens").props.onClick();
    chart(tree()).props.onKeyDown({ key: "End", preventDefault() {} });
    const panel = find(tree(), (node) => node.props.className === "debits-chart-tip");
    const html = renderToStaticMarkup(panel);
    expect(html).toContain("Débits du jour");
    expect(html).toContain("1 234,56 DH");
    expect(html).not.toContain("Cumul des débits");
  });
  it("retains touch details and does not invent values when touching an unrecorded future day", () => {
    const svg = find(tree(), (node) => node.type === "svg");
    const pointer = (day) => ({ clientX: 66 + (578 - 66) * (day - 1) / 30,
      currentTarget: { getBoundingClientRect: () => ({ left: 0, width: 600 }) } });
    svg.props.onPointerDown(pointer(20));
    chart(tree()).props.onPointerLeave({ pointerType: "touch" });
    expect(renderToStaticMarkup(tree())).toContain('aria-label="Détail des débits"');
    svg.props.onPointerDown(pointer(18));
    expect(renderToStaticMarkup(tree())).not.toContain('aria-label="Détail des débits"');
  });
  it("shows one empty message and preserves the mode selector without a misleading curve", () => {
    const html = renderToStaticMarkup(tree(mouvementsQuotidiens([], "2026-12")));
    expect(html.match(/Aucune écriture validée sur la période\./g)).toHaveLength(1);
    expect(html).toContain("Cumulés");
    expect(html).not.toContain('class="debits-cumulative-line"');
  });
  it("removes the future indication for past months and keeps the existing sparklines", () => {
    vi.setSystemTime(new Date("2027-01-01T12:00:00Z"));
    const html = renderToStaticMarkup(tree());
    expect(html).not.toContain("debits-current-boundary");
    expect(html).not.toContain("Dates futures, sans projection");
    expect(renderToStaticMarkup(Sparkline({ values: [0, 1, 2], color: "var(--fx-violet)" }))).toContain('class="sparkline"');
  });
});

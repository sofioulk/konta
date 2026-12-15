import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mouvementsQuotidiens } from "@/domain/selectors";
import { SummarySparkline } from "./AccountingSummaryCard";
import { summarySeries } from "./summarySparkline";

const hooks = vi.hoisted(() => ({ value: undefined }));
vi.mock("react", async (original) => ({ ...await original(),
  useId: () => "summary-test",
  useState: (initial) => {
    if (hooks.value === undefined) hooks.value = initial;
    return [hooks.value, (value) => {
      hooks.value = typeof value === "function" ? value(hooks.value) : value;
    }];
  },
}));

const entries = [5, 20].map((day) => ({
  dateEcriture: `2026-12-${String(day).padStart(2, "0")}`,
  lignes: [{ debitCentimes: 12345, creditCentimes: 12345 }],
}));
const series = summarySeries(mouvementsQuotidiens(entries, "2026-12"), entries);
const tree = () => SummarySparkline({ series, metric: "debitCentimes",
  label: "Total des débits", color: "var(--fx-violet)", today: "2026-12-15" });
const find = (view, predicate) => {
  if (Array.isArray(view)) return view.map((child) => find(child, predicate)).find(Boolean);
  if (!view?.props) return null;
  return predicate(view) ? view : find(view.props.children, predicate);
};

beforeEach(() => { hooks.value = undefined; });

describe("summary sparkline interactions", () => {
  it("exposes exact dates and values through keyboard navigation", () => {
    const chart = () => find(tree(), (node) => node.props.className === "summary-sparkline");
    expect(renderToStaticMarkup(tree())).toContain('tabindex="0"');
    expect(renderToStaticMarkup(tree())).toContain('aria-label="Total des débits selon la date comptable. Valeur finale : 246,90 DH."');
    chart().props.onFocus();
    expect(renderToStaticMarkup(tree())).toContain("20/12/2026");
    expect(renderToStaticMarkup(tree())).toContain("Écriture future déjà validée");
    chart().props.onKeyDown({ key: "Home", preventDefault() {} });
    expect(renderToStaticMarkup(tree())).toContain("01/12/2026");
    chart().props.onKeyDown({ key: "End", preventDefault() {} });
    expect(renderToStaticMarkup(tree())).toContain("246,90 DH");
    chart().props.onKeyDown({ key: "Escape", preventDefault() {} });
    expect(renderToStaticMarkup(tree())).not.toContain('role="tooltip"');
  });

  it("keeps touch selection and declines to invent a future-day value", () => {
    const svg = () => find(tree(), (node) => node.type === "svg");
    const chart = () => find(tree(), (node) => node.props.className === "summary-sparkline");
    const pointer = (x) => ({ clientX: x,
      currentTarget: { getBoundingClientRect: () => ({ left: 0, width: 120 }) } });
    svg().props.onPointerDown(pointer(76));
    chart().props.onPointerLeave({ pointerType: "touch" });
    expect(renderToStaticMarkup(tree())).toContain("20/12/2026");
    svg().props.onPointerMove(pointer(68));
    expect(renderToStaticMarkup(tree())).not.toContain('role="tooltip"');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LedgerLifeline } from "./LedgerLifeline";
import { calculerGrandLivre } from "@/domain/ledger";
import { formatMoney } from "@/utils/money";
import { formatDate } from "@/utils/dates";
import { numeroDefinitif } from "@/domain/selectors";
import { comptesReference, ecrituresReference, journauxDemo } from "@/test/fixtures/accounting";

const hooks = vi.hoisted(() => ({ cursor: 0, values: [] }));
vi.mock("react", async (original) => ({
  ...await original(), useId: () => "ledger-test", useRef: () => ({ current: null }),
  useEffect: () => {}, useMemo: (compute) => compute(),
  useState: (initial) => {
    const index = hooks.cursor++;
    if (!(index in hooks.values)) hooks.values[index] = initial;
    return [hooks.values[index], (next) => {
      hooks.values[index] = typeof next === "function" ? next(hooks.values[index]) : next;
    }];
  },
}));
const bounds = { debut: "2026-12-01", fin: "2026-12-31" };
const ledger = calculerGrandLivre(comptesReference.find((account) => account.numeroCompte === "5141"),
  ecrituresReference, bounds, journauxDemo);
const tree = (data = ledger) => {
  hooks.cursor = 0;
  return LedgerLifeline({ ledger: data, journals: journauxDemo, periodStart: bounds.debut, periodEnd: bounds.fin });
};
const chart = (view) => view.props.children.find((child) => child?.props?.className === "ledger-balance-chart");
const key = (value) => chart(tree()).props.onKeyDown({ key: value, preventDefault() {} });
beforeEach(() => {
  hooks.values = [];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
});
afterEach(() => { vi.useRealTimers(); });

describe("ledger chart metadata and keyboard tooltips", () => {
  it("uses the actual opening, movement references and exact final table balance", () => {
    chart(tree()).props.onFocus();
    expect(renderToStaticMarkup(tree())).toContain(`Solde : ${formatMoney(ledger.soldeOuvertureCentimes)}`);
    key("ArrowRight");
    const first = ledger.lignes[0];
    let html = renderToStaticMarkup(tree());
    expect(html).toContain(formatDate(first.ecriture.dateEcriture));
    expect(html).toContain(numeroDefinitif(first.ecriture, journauxDemo.find((j) => j.id === first.ecriture.journalId)));
    expect(html).toContain(`Solde : ${formatMoney(first.soldeCentimes)}`);
    expect(html).toContain(`Pièce : ${first.ecriture.referencePiece}`);
    expect(html).toContain(first.ecriture.libelleEcriture);
    expect(html).toContain(`Débit : ${formatMoney(first.debitCentimes)}`);
    expect(html).toContain(`Crédit : ${formatMoney(first.creditCentimes)}`);
    key("End");
    html = renderToStaticMarkup(tree());
    expect(html).toContain(`Solde : ${formatMoney(ledger.soldeClotureCentimes)}`);
    expect(html).toContain(">Date comptable</text>");
    expect(html).toContain("Solde comptabilisé");
    expect(html).toContain("Solde d’ouverture");
    expect(html).not.toContain("Ouverture au 01/12/2026");
    expect(html).toContain("Solde positif : débiteur");
    expect(html).toContain("Solde négatif : créditeur");
    expect(html).toContain('class="ledger-zero-line"');
    key("Escape");
    expect(renderToStaticMarkup(tree())).not.toContain('aria-label="Détail du solde"');
  });
  it.each([[10000, "Débiteur"], [-10000, "Créditeur"], [0, "Solde nul"]])("preserves empty-period closing status %s", (value, status) => {
    const html = renderToStaticMarkup(tree({ ...ledger, lignes: [], soldeOuvertureCentimes: value, soldeClotureCentimes: value }));
    expect(html).toContain(status);
    expect(html).toContain(formatMoney(Math.abs(value)));
    expect(html).toContain("Aucun mouvement sur la période : solde inchangé.");
    expect(html).not.toContain("NaN");
  });
  it("allows a touch selection to remain visible after the pointer leaves", () => {
    const svg = chart(tree()).props.children.find((child) => child?.type === "svg");
    svg.props.onPointerDown({ clientX: 346, clientY: 100, currentTarget: {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 216 }),
    } });
    chart(tree()).props.onPointerLeave({ pointerType: "touch" });
    const html = renderToStaticMarkup(tree());
    expect(html).toContain('aria-label="Détail du solde"');
    expect(html).toContain(`Solde : ${formatMoney(ledger.soldeClotureCentimes)}`);
  });
  it("lets users inspect every same-day movement, including debit, credit and description", () => {
    const sameDay = { ...ledger, lignes: ledger.lignes.map((line) => ({ ...line,
      ecriture: { ...line.ecriture, dateEcriture: "2026-12-10" },
    })) };
    chart(tree(sameDay)).props.onFocus();
    for (const [i, line] of sameDay.lignes.entries()) {
      const panel = chart(tree(sameDay)).props.children.find((child) => child?.props?.className === "ledger-balance-tooltip");
      const controls = panel.props.children[0];
      controls.props.children.find((child) => child?.props?.["aria-label"] === "Solde suivant").props.onClick();
      const html = renderToStaticMarkup(tree(sameDay));
      expect(html).toContain(`Mouvement ${i + 1} sur ${sameDay.lignes.length} ce jour`);
      expect(html).toContain(line.ecriture.libelleEcriture);
      expect(html).toContain(`Solde : ${formatMoney(line.soldeCentimes)}`);
      expect(html).toContain(`<dt>Débit</dt><dd>${formatMoney(line.debitCentimes)}</dd>`);
      expect(html).toContain(`<dt>Crédit</dt><dd>${formatMoney(line.creditCentimes)}</dd>`);
    }
  });
  it("distinguishes future validated movements without removing them from the recorded closing balance", () => {
    const futureLedger = { ...ledger, lignes: ledger.lignes.map((line) => ({ ...line,
      ecriture: { ...line.ecriture, dateEcriture: "2026-12-20" },
    })) };
    chart(tree(futureLedger)).props.onKeyDown({ key: "End", preventDefault() {} });
    const html = renderToStaticMarkup(tree(futureLedger));
    expect(html).toContain("Période future après le 15/12/2026 : aucune projection.");
    expect(html).toContain("Aujourd’hui · 15/12");
    expect(html).toContain('class="ledger-future-movements"');
    expect(html).toContain("Mouvement à date future déjà validé");
    expect(html).toContain(`Solde : ${formatMoney(ledger.soldeClotureCentimes)}`);
    expect(html).toContain("restent incluses dans le solde comptabilisé");
    expect(html).not.toContain("ledger-future-notice");
    expect(html.indexOf('class="ledger-balance-legend muted"')).toBeGreaterThan(html.indexOf("</svg>"));
    expect(html).toContain('class="ledger-movement-markers"');
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("uses an explicit Casablanca timezone and removes the future notice for a completed period", () => {
    const DateTimeFormat = Intl.DateTimeFormat;
    const formatter = vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (locale, options) {
      return new DateTimeFormat(locale, options);
    });
    try {
      expect(renderToStaticMarkup(tree())).toContain("Période future après le 15/12/2026");
      expect(formatter).toHaveBeenCalledWith("sv-SE", { timeZone: "Africa/Casablanca" });
    } finally {
      formatter.mockRestore();
    }
    vi.setSystemTime(new Date("2027-01-01T00:30:00Z"));
    const html = renderToStaticMarkup(tree());
    expect(html).not.toContain("Période future");
    expect(html).not.toContain("ledger-current-boundary");
    expect(html).toContain(">Solde de clôture</dt>");
    expect(html).toContain(`class="ledger-closing">${formatMoney(Math.abs(ledger.soldeClotureCentimes))}`);
  });
  it.each([260, 360, 720, 1120])("keeps the same balances and accessible details at chart width %s", (width) => {
    hooks.values = [width, -1];
    const view = tree();
    chart(view).props.onFocus();
    chart(tree()).props.onKeyDown({ key: "End", preventDefault() {} });
    const html = renderToStaticMarkup(tree());
    expect(html).toContain(`Solde : ${formatMoney(ledger.soldeClotureCentimes)}`);
    expect(html).toContain("Aujourd’hui");
    expect(html.includes('class="ledger-future-annotation"')).toBe(width >= 720);
    expect(html).toContain('class="ledger-movement-markers"');
    expect(html).not.toContain("NaN");
  });
});

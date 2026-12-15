import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HistoryTable } from "./HistoryTable";

const snapshot = (id, start, end, net = 10000) => Object.freeze({
  id, periodeDebut: start, periodeFin: end,
  dateGeneration: "2026-12-15T09:30:45Z",
  montantNetCentimes: net,
});
const render = (items) => renderToStaticMarkup(createElement(HistoryTable, {
  items: Object.freeze(items), onConsult: () => {},
}));

describe("saved VAT summaries table", () => {
  it.each([
    ["2026-12-01", "2026-12-31", "Décembre 2026"],
    ["2024-02-01", "2024-02-29", "Février 2024"],
    ["2025-02-01", "2025-02-28", "Février 2025"],
    ["2026-12-05", "2026-12-31", "05/12/2026 – 31/12/2026"],
    ["2025-11-15", "2026-02-28", "15/11/2025 – 28/02/2026"],
  ])("formats the actual period without rounding its boundaries (%s, %s)", (start, end, label) => {
    const html = render([snapshot("1", start, end)]);
    expect(html).toContain(`<th scope="row" class="tva-history-period">${label}<small`);
    expect(html).toContain("Consulter le récapitulatif du");
  });

  it("retains all same-month snapshots, unique references, signed totals and indicative situations", () => {
    const html = render([
      snapshot("9007199254740993", "2026-12-01", "2026-12-31", 10000),
      snapshot("9007199254740994", "2026-12-01", "2026-12-31", -700),
      snapshot("9007199254740995", "2026-12-01", "2026-12-31", 0),
    ]);
    expect(html.match(/class="tva-history-row"/g)).toHaveLength(3);
    for (const id of ["9007199254740993", "9007199254740994", "9007199254740995"]) {
      expect(html).toContain(`Réf. ${id}`);
      expect(html).toContain(`Consulter le récapitulatif du 01/12/2026 au 31/12/2026 · ID ${id}`);
    }
    expect(html).toContain('<td class="mono tva-history-amount">-7,00</td>');
    expect(html).toContain('<td class="mono tva-history-amount">0,00</td>');
    expect(html).toContain("TVA à payer — indicative");
    expect(html).toContain("Crédit de TVA — indicatif");
    expect(html).toContain("Solde nul");
  });

  it("uses five column headers, exact generation instants and a single shared timezone note", () => {
    const html = render([
      snapshot("1", "2026-12-01", "2026-12-31"),
      snapshot("2", "2026-12-01", "2026-12-31"),
    ]);
    expect(html.match(/scope="col"/g)).toHaveLength(5);
    expect(html.match(/Heure de Casablanca/g)).toHaveLength(1);
    expect(html).toContain('class="tva-history-action">Actions</th>');
    expect(html.match(/dateTime="2026-12-15T09:30:45Z"/g)).toHaveLength(2);
    // Keep seconds without hard-coding an offset for the runtime's IANA rules.
    expect(html).toMatch(/15\/12\/2026 \d{2}:30:45<\/time>/);
    expect(html).toContain('aria-describedby="tva-history-timezone"');
    expect(html).toContain('role="region" aria-label="Historique des récapitulatifs TVA" tabindex="0"');
  });
});

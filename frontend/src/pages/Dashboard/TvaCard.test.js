import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { formatMoney } from "@/utils/money";
import { TvaCard, tvaComparison } from "./TvaCard";

vi.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

describe("dashboard TVA card", () => {
  it("keeps very large exact amounts and scales both bars against the larger component", () => {
    const billed = Number.MAX_SAFE_INTEGER - 10;
    const recoverable = Number.MAX_SAFE_INTEGER - 20;
    const tva = {
      tvaCollecteeCentimes: billed,
      tvaDeductibleCentimes: recoverable,
      montantNetCentimes: 10,
    };
    const html = renderToStaticMarkup(createElement(TvaCard, { tva }));
    expect(html).toContain(formatMoney(billed));
    expect(html).toContain(formatMoney(recoverable));
    expect(html).toContain(`<strong class="mono dashboard-tva__net-amount">${formatMoney(10)}</strong>`);
    expect(tvaComparison(billed, recoverable).billedPercent).toBe(100);
    expect(tvaComparison(billed, recoverable).recoverablePercent).toBeCloseTo(100, 3);
    expect(html.match(/class="dashboard-tva__comparison"/g)).toHaveLength(2);
  });

  it("uses a shared maximum for a readable 100 % / 49.66 % comparison", () => {
    const comparison = tvaComparison(612000, 303898);
    expect(comparison.billedPercent).toBe(100);
    expect(comparison.recoverablePercent).toBeCloseTo(49.66, 2);
    const html = renderToStaticMarkup(createElement(TvaCard, { tva: {
      tvaCollecteeCentimes: 612000, tvaDeductibleCentimes: 303898,
      montantNetCentimes: 308102,
    } }));
    expect(html).toContain('class="dashboard-tva__billed" style="width:100%"');
    expect(html).toContain(`class="dashboard-tva__recoverable" style="width:${comparison.recoverablePercent}%"`);
    expect(html).toContain("TVA à payer — indicative");
    expect(html).toContain("Calcul indicatif basé sur les écritures validées de la période.");
  });

  it("shows signed values and status without a comparison for negative components", () => {
    const tva = {
      tvaCollecteeCentimes: -500,
      tvaDeductibleCentimes: 200,
      montantNetCentimes: -700,
    };
    const html = renderToStaticMarkup(createElement(TvaCard, { tva }));
    expect(html).toContain(`<strong class="mono dashboard-tva__net-amount">-7,00 DH</strong>`);
    expect(html).toContain("Crédit de TVA — indicatif");
    expect(html).toContain("-5,00 DH");
    expect(html).not.toContain('class="dashboard-tva__comparison"');
    expect(tvaComparison(0, 0)).toBeNull();
    expect(tvaComparison(-1, -2)).toBeNull();
    expect(tvaComparison(0, 12000)).toEqual({ billedPercent: 0, recoverablePercent: 100 });
  });

  it("shows a calculation error without showing an invented zero balance", () => {
    const html = renderToStaticMarkup(createElement(TvaCard, {
      tva: null,
      error: "Comptes TVA requis.",
    }));
    expect(html).toContain('role="alert"');
    expect(html).toContain("TVA indisponible : Comptes TVA requis.");
    expect(html).not.toContain("0,00 DH");
    expect(html).not.toContain("Solde nul");
    expect(html).not.toContain("dashboard-tva__comparison");
  });
});

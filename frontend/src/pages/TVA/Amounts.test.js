import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Amounts } from "./Amounts";
import { formatAmount, formatMoney } from "@/utils/money";

describe("TVA financial presentation", () => {
  it.each([
    [20000, 10000, 10000, "payable", "TVA à payer — indicative"],
    [-500, 200, -700, "credit", "Crédit de TVA — indicatif"],
    [20000, 20000, 0, "zero", "Solde nul"],
  ])("distinguishes the signed net position without altering the snapshot (%s, %s)",
    (billed, recoverable, net, kind, label) => {
      const snapshot = Object.freeze({
        tvaCollecteeCentimes: billed,
        tvaDeductibleCentimes: recoverable,
        montantNetCentimes: net,
      });
      const html = renderToStaticMarkup(createElement(Amounts, { snapshot }));
      expect(html).toContain(`data-vat-state="${kind}"`);
      expect(html).toContain(label);
      expect(html).toContain(`<dt>TVA facturée nette</dt><dd class="mono">${formatMoney(billed)}</dd>`);
      expect(html).toContain(`<dt>TVA récupérable nette</dt><dd class="mono">${formatMoney(recoverable)}</dd>`);
      expect(html).toContain(`<strong class="mono">${formatMoney(net)}</strong>`);
      expect(html.match(/class="tva-summary-card/g)).toHaveLength(3);
      expect(html).not.toContain("tva-calculation-detail");
    });

  it("keeps the printable table, signed amounts and negative-movement explanation", () => {
    const snapshot = Object.freeze({
      tvaCollecteeCentimes: -500,
      tvaDeductibleCentimes: 200,
      montantNetCentimes: -700,
    });
    const html = renderToStaticMarkup(createElement(Amounts, { snapshot, print: true }));
    expect(html).toContain('aria-label="Montants du récapitulatif TVA"');
    expect(html).toContain(`<td>TVA facturée nette</td><td class="mono">${formatAmount(-500)}</td>`);
    expect(html).toContain(`<td>TVA récupérable nette</td><td class="mono">${formatAmount(200)}</td>`);
    expect(html).toContain(`<th scope="row">Solde net de TVA</th><th class="mono">${formatAmount(-700)}</th>`);
    expect(html).toContain("Un montant négatif indique un mouvement net de sens opposé");
    expect(html).not.toContain("tva-summary-card");
  });
});

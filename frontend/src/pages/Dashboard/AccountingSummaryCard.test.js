import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { calculerRapports } from "@/hooks/useRapports";
import { comptesReference, ecrituresReference, journauxDemo } from "@/test/fixtures/accounting";
import { AccountingSummaryCard } from "./AccountingSummaryCard";

vi.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

const report = (entries) => ({
  ...calculerRapports({ comptes: comptesReference, journaux: journauxDemo, ecritures: entries },
    { debut: "2026-12-01", fin: "2026-12-31" }, "2026-12", "u1"),
  bornes: { debut: "2026-12-01", fin: "2026-12-31" },
  ecritures: entries,
});
const html = (data) => renderToStaticMarkup(createElement(AccountingSummaryCard, { report: data }));

describe("dashboard accounting summary card", () => {
  it("shows exact totals, three accessible sparklines, a compact balance and the draft link", () => {
    const draft = { ...ecrituresReference[2], id: "draft", validatedAt: null, numeroEcriture: null,
      dateEcriture: "2026-12-07", datePiece: null, referencePiece: null };
    const result = html(report([...ecrituresReference, draft]));
    expect(result).toContain("3 220,00");
    expect(result).toContain("4 écritures");
    expect(result).toContain("9 lignes comptables");
    expect(result.match(/class="summary-sparkline"/g)).toHaveLength(3);
    expect(result).toContain('data-accounting-state="balanced"');
    expect(result).toContain("Équilibre comptable");
    expect(result).toContain("Débits = Crédits");
    expect(result).toContain("1 brouillon sur la période");
    expect(result).toContain('tabindex="0"');
    expect(result).toContain('aria-live="polite"');
  });

  it("uses a neutral ring for no validated movement and counts drafts only in the footer", () => {
    const draft = { ...ecrituresReference[2], id: "draft", validatedAt: null, numeroEcriture: null,
      dateEcriture: "2026-12-07", datePiece: null, referencePiece: null };
    const result = html(report([draft]));
    expect(result).toContain('data-accounting-state="empty"');
    expect(result).toContain("Période sans mouvement");
    expect(result).not.toContain('class="ring-ok"');
    expect(result).toContain("1 brouillon sur la période");
    expect(result).toContain("0 lignes comptables");
  });

  it("does not infer integrity solely from equal totals", () => {
    const data = report(ecrituresReference);
    data.balance = { ...data.balance, equilibree: false };
    const result = html(data);
    expect(result).toContain('data-accounting-state="anomaly"');
    expect(result).toContain("Anomalie comptable");
    expect(result).not.toContain('class="ring-ok"');
    expect(result).not.toContain("Débits = Crédits");
  });

  it("shows a neutral draft message when there are no drafts", () => {
    const result = html(report(ecrituresReference));
    expect(result).toContain("Aucun brouillon sur la période");
    expect(result).not.toContain("brouillons sur la période <svg");
  });

  it("keeps the draft navigation action on the footer button", () => {
    const draft = { ...ecrituresReference[2], id: "draft", validatedAt: null, numeroEcriture: null,
      dateEcriture: "2026-12-07", datePiece: null, referencePiece: null };
    const onDrafts = vi.fn();
    const view = AccountingSummaryCard({ report: report([draft]), onDrafts });
    const children = view.props.children;
    const footer = children[2];
    const button = footer.props.children[1];
    expect(button.props.className).toContain("summary-footer__drafts");
    button.props.onClick();
    expect(onDrafts).toHaveBeenCalledOnce();
  });
});

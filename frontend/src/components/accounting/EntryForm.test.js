import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EntryForm } from "./EntryForm";
import { comptesDemo, journauxDemo } from "@/test/fixtures/accounting";

vi.mock("@/context/DataContext", () => ({ useData: () => ({
  comptes: comptesDemo.map((account) => ({ ...account, libelleCompte: account.libelleCompte + " — " + "Libellé long ".repeat(15) })),
  journaux: journauxDemo, ecritures: [], fraicheur: "fresh",
}) }));
vi.mock("@/context/PeriodContext", () => ({ usePeriod: () => ({ periode: "2026-12", setPeriode: vi.fn() }) }));
vi.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
vi.mock("react-router-dom", async (original) => ({ ...await original(),
  useBlocker: () => ({ state: "unblocked" }), useNavigate: () => vi.fn(), useLocation: () => ({ key: "entry-test" }),
}));
const line = (id, compteId, debitCentimes = 0, creditCentimes = 0) => ({ id, compteId, debitCentimes, creditCentimes });
const render = (lines, label = "Opération comptable") => renderToStaticMarkup(createElement(EntryForm, {
  mode: "create",
  existing: lines ? { dateEcriture: "2026-12-15", journalId: "jVE", libelleEcriture: label,
    lignes: lines, referencePiece: "PIECE-1", datePiece: "2026-12-15" } : undefined,
}));

describe("entry form presentation", () => {
  it("announces an empty form once and shares document validation instructions", () => {
    const html = render();
    expect(html.match(/Formulaire vide/g)).toHaveLength(1);
    expect(html).not.toContain("Saisissez les montants");
    expect(html).not.toContain("Aucun montant");
    expect(html.match(/requises pour la validation/g)).toHaveLength(1);
    expect(html).toContain('id="entry-document-help"');
    expect(html).toContain('class="entry-column-headings muted"');
    expect(html).toContain('<label for="entry-date">Date comptable</label>');
    expect(html).toContain('id="entry-date"');
    expect(html).toContain('<label for="entry-document-date">Date de pièce</label>');
    expect(html).toContain('id="entry-document-date"');
  });
  it.each([
    [[line("1", "c3421", 120000), line("2", "", 0, 120000)], "Certaines lignes sont incomplètes"],
    [[line("1", "c3421", 120000), line("2", "c7111", 0, 100000)], "Écriture déséquilibrée"],
    [[line("1", "c3421", 120000), line("2", "c7111", 0, 100000), line("3", "c4455", 0, 20000)], "Écriture équilibrée · prête à être enregistrée comme brouillon"],
    [[line("1", "c3421", 9007199254740991), line("2", "c7111", 0, 9007199254740991)], "Écriture équilibrée · prête à être enregistrée comme brouillon"],
  ])("keeps the distinct live status for %j", (lines, status) => {
    const html = render(lines);
    expect(html).toContain(status);
    expect(html.match(/role="combobox"/g)).toHaveLength(lines.length);
    expect(html).toContain('aria-label="Débit ligne 1"');
    if (lines[0].debitCentimes === Number.MAX_SAFE_INTEGER)
      expect(html).toContain("90 071 992 547 409,91 DH");
  });
});

import { describe, it, expect, beforeEach } from "vitest";
import {
  comptesDemo,
  ecrituresDemo,
  journauxDemo,
} from "@/services/mock/demoData";
import {
  mockAccountingService as service,
  mockAuthService,
} from "@/services/mock/mockService";
import { validerEcriture } from "./entryValidation";
import { calculerGrandLivre } from "./ledger";
import { calculerBalance } from "./balance";
import { calculerTva } from "./tva";
import {
  dhToCentimes,
  parseMoneyInput,
  formatMoney,
  additionnerCentimes,
} from "@/utils/money";
import { dateValide } from "@/utils/dates";
import { periodeVersBornes } from "@/context/PeriodContext";
import { dansPeriode, mouvementsQuotidiens } from "./selectors";
const p = { debut: "2026-11-01", fin: "2026-11-30" },
  entry = () => structuredClone(ecrituresDemo[0]),
  validate = (e) =>
    validerEcriture(e, ecrituresDemo, comptesDemo, journauxDemo);
describe("saisie et précision", () => {
  it.each(["abc", "1,234", "-5", "Infinity", "90071992547410"])(
    "refuse le montant %s sans casser la saisie",
    (v) => expect(parseMoneyInput(v)).toBeNull(),
  );
  it.each([
    ["1 200,10", 120010],
    ["0,01", 1],
    ["10.2", 1020],
  ])("convertit %s en centimes", (v, n) =>
    expect(dhToCentimes(String(v))).toBe(n),
  );
  it("additionne exactement 0,10 et 0,20 DH", () =>
    expect(formatMoney(dhToCentimes("0,10") + dhToCentimes("0,20"))).toBe(
      "0,30 DH",
    ));
  it.each(["2026-02-30", "2026-13-01", "2026-11-31", "2026-1-01", ""])(
    "refuse la date %s",
    (date) => expect(dateValide(date)).toBe(false),
  );
  it("accepte le 29 février bissextile", () =>
    expect(dateValide("2024-02-29")).toBe(true));
  it("borne les années et atteint les mois des autres années", () => {
    expect(dateValide("1899-12-31")).toBe(false);
    expect(dateValide("1900-01-01")).toBe(true);
    expect(dateValide("2099-12-31")).toBe(true);
    expect(dateValide("2100-01-01")).toBe(false);
    expect(periodeVersBornes("2024-02")).toEqual({
      debut: "2024-02-01",
      fin: "2024-02-29",
    });
  });
  it("refuse les références dupliquées avec espaces et casse différente", () => {
    const e = entry();
    e.id = "new";
    e.reference = " ve-2026-001 ";
    expect(validate(e).some((x) => x.champ === "reference")).toBe(true);
  });
  it.each(["reference", "libelleEcriture"])("exige %s", (k) => {
    const e = entry();
    e[k] = " ";
    expect(validate(e).some((x) => x.champ === k)).toBe(true);
  });
  it("refuse un journal inconnu", () => {
    const e = entry();
    e.journalId = "unknown";
    expect(validate(e).some((x) => x.champ === "journalId")).toBe(true);
  });
  it("refuse une ligne unique", () => {
    const e = entry();
    e.lignes = e.lignes.slice(0, 1);
    expect(validate(e).some((x) => x.champ === "lignes")).toBe(true);
  });
  it.each([
    [-1, 0],
    [1.5, 0],
    [100, 100],
    [0, 0],
    [NaN, 0],
    [Number.MAX_SAFE_INTEGER + 1, 0],
  ])("refuse la ligne %s / %s", (debit, credit) => {
    const e = entry();
    e.lignes[0].debitCentimes = debit;
    e.lignes[0].creditCentimes = credit;
    expect(validate(e).length).toBeGreaterThan(0);
  });
  it("refuse un compte inconnu", () => {
    const e = entry();
    e.lignes[0].compteId = "missing";
    expect(validate(e).some((x) => x.champ === "lignes.0.compteId")).toBe(true);
  });
});
describe("rapports sans perte de lignes", () => {
  it("conserve deux mouvements opposés du même compte", () => {
    const e = entry();
    e.lignes = [
      {
        id: "a",
        compteId: "c3421",
        debitCentimes: 100,
        creditCentimes: 0,
        ordre: 1,
      },
      {
        id: "b",
        compteId: "c3421",
        debitCentimes: 0,
        creditCentimes: 100,
        ordre: 2,
      },
    ];
    const gl = calculerGrandLivre(comptesDemo[0], [e], p);
    expect(gl.lignes.map((l) => l.soldeCentimes)).toEqual([100, 0]);
    expect(gl.soldeClotureCentimes).toBe(0);
  });
  it("reporte un solde initial et exclut les mouvements futurs", () => {
    const old = entry();
    old.dateEcriture = "2026-10-31";
    const future = entry();
    future.dateEcriture = "2026-12-01";
    const gl = calculerGrandLivre(
      comptesDemo[0],
      [old, ...ecrituresDemo, future],
      p,
    );
    expect(gl.soldeOuvertureCentimes).toBe(120000);
    expect(gl.soldeClotureCentimes).toBe(240000);
  });
  it("détecte deux écritures erronées qui se compensent globalement", () => {
    const a = entry(),
      b = entry();
    a.lignes[0].debitCentimes += 100;
    b.lignes[0].debitCentimes -= 100;
    const balance = calculerBalance(comptesDemo, [a, b], p, journauxDemo);
    expect(balance.totalDebitCentimes).toBe(balance.totalCreditCentimes);
    expect(balance.equilibree).toBe(false);
    expect(balance.ecrituresDesequilibrees).toHaveLength(2);
  });
  it("refuse de déclarer équilibrées des références comptables orphelines", () => {
    const orphanAccount = entry();
    orphanAccount.lignes[0].compteId = "missing";
    const orphanJournal = entry();
    orphanJournal.journalId = "missing";
    expect(
      calculerBalance(comptesDemo, [orphanAccount], p, journauxDemo).equilibree,
    ).toBe(false);
    expect(
      calculerBalance(comptesDemo, [orphanJournal], p, journauxDemo).equilibree,
    ).toBe(false);
  });
  it("signale une somme hors de la plage sûre", () => {
    expect(() => additionnerCentimes(Number.MAX_SAFE_INTEGER, 1)).toThrow();
  });
  it("refuse une configuration TVA sans les deux comptes", () => {
    expect(() =>
      calculerTva(
        comptesDemo.filter((compte) => compte.numeroCompte !== "4455"),
        ecrituresDemo,
        p,
      ),
    ).toThrow("4455");
  });
  it("calcule un crédit de TVA et les extournes", () => {
    const e = entry();
    e.lignes = [
      {
        id: "x",
        compteId: "c4455",
        debitCentimes: 5000,
        creditCentimes: 0,
        ordre: 1,
      },
      {
        id: "y",
        compteId: "c3455",
        debitCentimes: 0,
        creditCentimes: 2000,
        ordre: 2,
      },
    ];
    expect(calculerTva(comptesDemo, [e], p)).toMatchObject({
      montantNetCentimes: -3000,
      aPayerCentimes: 0,
      creditCentimes: 3000,
    });
  });
  it("adapte le graphique aux mois et calcule le cumul", () => {
    expect(mouvementsQuotidiens([], "2026-02")).toHaveLength(28);
    const m = mouvementsQuotidiens(ecrituresDemo, "2026-11");
    expect(m.at(-1)?.cumulCentimes).toBe(180000);
    expect(m[4].jourCentimes).toBe(120000);
    expect(
      dansPeriode(ecrituresDemo, { debut: "2026-10-01", fin: "2026-10-31" }),
    ).toEqual([]);
  });
});
describe("service en mémoire", () => {
  beforeEach(async () => {
    await service.reinitialiserDemo?.();
    await mockAuthService.connexion("test@konta.ma", "demo1234");
  });
  it("refuse aussi une écriture invalide au niveau du service", async () => {
    const e = entry();
    e.lignes[0].debitCentimes = 1;
    await expect(service.creerEcriture(e)).rejects.toThrow();
  });
  it("retourne des copies indépendantes", async () => {
    const entries = await service.listerEcritures();
    entries[0].lignes[0].debitCentimes = 1;
    expect((await service.listerEcritures())[0].lignes[0].debitCentimes).toBe(
      120000,
    );
  });
  it("fige la TVA après modification ultérieure des écritures", async () => {
    const saved = await service.creerDeclarationTva({
      id: "snapshot",
      periodeDebut: p.debut,
      periodeFin: p.fin,
      tvaCollecteeCentimes: 0,
      tvaDeductibleCentimes: 0,
      montantNetCentimes: 0,
      dateGeneration: "2026-11-13",
      utilisateurId: "u1",
    });
    expect(saved.id).not.toBe("snapshot");
    expect(saved.utilisateurId).toBe("u1");
    expect(saved.montantNetCentimes).toBe(10000);
    await service.supprimerEcriture("e1");
    expect((await service.listerDeclarationsTva())[0].montantNetCentimes).toBe(
      10000,
    );
  });
  it("interdit de supprimer un compte utilisé", async () => {
    await expect(service.supprimerCompte("c3421")).rejects.toThrow("utilisé");
  });
  it("gère création et suppression de compte libre", async () => {
    const saved = await service.enregistrerCompte({
      id: "new",
      numeroCompte: "1234",
      libelleCompte: "Compte de test",
      typeCompte: "Actif",
    });
    expect(saved.id).not.toBe("new");
    expect((await service.listerComptes()).some((c) => c.id === saved.id)).toBe(
      true,
    );
    await service.supprimerCompte(saved.id);
    expect((await service.listerComptes()).some((c) => c.id === saved.id)).toBe(
      false,
    );
  });
  it("attribue les IDs, l’ordre des lignes et le propriétaire côté service", async () => {
    const draft = entry();
    draft.id = "client-entry";
    draft.reference = "VE-2026-NEW";
    draft.utilisateurId = "another-user";
    draft.lignes = draft.lignes.map((line, index) => ({
      ...line,
      id: `client-line-${index}`,
      ordre: 90 - index,
    }));
    const saved = await service.creerEcriture(draft);
    expect(saved.id).not.toBe(draft.id);
    expect(saved.utilisateurId).toBe("u1");
    expect(saved.lignes.map((line) => line.ordre)).toEqual([1, 2, 3]);
    expect(
      saved.lignes.every((line) => !line.id.startsWith("client-line")),
    ).toBe(true);
    const updated = await service.modifierEcriture({
      ...saved,
      utilisateurId: "another-user",
      lignes: saved.lignes.map((line) => ({ ...line, id: "spoofed" })),
    });
    expect(updated.id).toBe(saved.id);
    expect(updated.utilisateurId).toBe("u1");
    expect(updated.lignes.every((line) => line.id !== "spoofed")).toBe(true);
  });
  it("refuse les mutations sans session", async () => {
    await mockAuthService.deconnexion();
    await expect(
      service.enregistrerCompte({
        numeroCompte: "1234",
        libelleCompte: "Compte",
        typeCompte: "Actif",
      }),
    ).rejects.toMatchObject({ statut: 401 });
    await expect(service.creerEcriture(entry())).rejects.toMatchObject({
      statut: 401,
    });
    await expect(
      service.creerDeclarationTva({ periodeDebut: p.debut, periodeFin: p.fin }),
    ).rejects.toMatchObject({ statut: 401 });
  });
  it("authentifie, modifie le profil et déconnecte", async () => {
    await mockAuthService.connexion("test@konta.ma", "demo1234");
    await mockAuthService.modifierProfil("Nouveau nom", "test@konta.ma");
    expect((await mockAuthService.utilisateur())?.nom).toBe("Nouveau nom");
    await mockAuthService.deconnexion();
    expect(await mockAuthService.utilisateur()).toBeNull();
  });
});

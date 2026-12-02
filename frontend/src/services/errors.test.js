import { describe, expect, it } from "vitest";
import { ServiceError, lireErreurFormulaire } from "./errors";

describe("erreurs de validation Laravel", () => {
  it("associe name, password et les lignes imbriquées aux contrôles frontend", () => {
    const result = lireErreurFormulaire(
      new ServiceError("Données invalides.", 422, {
        name: ["Le nom est requis."],
        password_confirmation: ["La confirmation ne correspond pas."],
        "lignes.0.compte_id": ["Compte non autorisé."],
        "lignes.1.debit_centimes": ["Débit invalide."],
      }),
      {
        name: "nom",
        passwordConfirmation: "pwd",
        debitCentimes: "debit",
      },
    );
    expect(result.champs).toMatchObject({
      nom: "Le nom est requis.",
      pwd: "La confirmation ne correspond pas.",
      "lignes.0.compteId": "Compte non autorisé.",
      "lignes.1.debit": "Débit invalide.",
    });
    expect(result.message).toContain("Compte non autorisé.");
  });

  it("conserve le message général quand Laravel ne fournit pas de champs", () => {
    expect(
      lireErreurFormulaire(new ServiceError("Conflit", 409)),
    ).toMatchObject({
      message: "Conflit",
      champs: {},
    });
    expect(
      lireErreurFormulaire(new ServiceError("Corrigez le formulaire", 422)),
    ).toMatchObject({
      message: "Corrigez le formulaire",
      champs: {},
    });
  });
});

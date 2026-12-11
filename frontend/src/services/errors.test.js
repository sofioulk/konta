import { describe, expect, it } from "vitest";
import { ServiceError, lireErreurFormulaire } from "./errors";
import { traduireErreur } from "./errors";
import { AxiosError } from "axios";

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

  it("affiche le détail français d’une erreur d’intégrité du registre", () => {
    const message = "Données comptables incohérentes : le type enregistré d’un compte comptable ne correspond pas à son numéro.";
    const error = new AxiosError("Request failed");
    error.response = { status: 422, data: { message, errors: { comptes: [message] } } };
    expect(lireErreurFormulaire(traduireErreur(error))).toMatchObject({
      message, champs: { comptes: message },
    });
  });
});
it.each([401, 419, 404, 409, 412, 422, 428, 429])(
  "conserve le statut HTTP %i et les données structurées",
  (status) => {
    const error = new AxiosError("Server error");
    error.response = {
      status,
      data: { code: "TVA_PREVIEW_CHANGED", montantNetCentimes: -25,
        errors: { dateEcriture: ["Date invalide."] } },
    };
    const translated = traduireErreur(error);
    expect(translated.statut).toBe(status);
    expect(translated.donnees.code).toBe("TVA_PREVIEW_CHANGED");
    expect(translated.champs.dateEcriture).toEqual(["Date invalide."]);
  },
);
it("distingue une erreur réseau d'une collection vide", () => {
  const translated = traduireErreur(new AxiosError("Network Error"));
  expect(translated.statut).toBeUndefined();
  expect(translated.message).toContain("Connexion");
});

it("conserve les conflits comptables précis et distingue les changements de session", () => {
  const error = new AxiosError("Conflict");
  const message = "Un compte lié à une écriture validée est immuable.";
  error.response = { status: 409, data: { message } };
  expect(traduireErreur(error).message).toBe(message);
  error.response.data.code = "SESSION_CHANGED";
  expect(traduireErreur(error).message).toContain("La session a changé");
  for (const invalid of [undefined, null, "  ", {}, 12]) {
    error.response.data = { message: invalid };
    expect(traduireErreur(error).message).toBe("Cette opération entre en conflit avec les données existantes.");
  }
  error.response = { status: 500, data: { message: "Synthetic private SQL diagnostic" } };
  expect(traduireErreur(error).message).toBe("Le serveur est momentanément indisponible.");
});

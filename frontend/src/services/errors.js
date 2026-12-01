import axios from "axios";
export class ServiceError extends Error {
  statut;
  champs;
  constructor(message, statut, champs) {
    super(message);
    this.statut = statut;
    this.champs = champs;
  }
}
export const traduireErreur = (error) => {
  if (error instanceof ServiceError) return error;
  if (axios.isAxiosError(error)) {
    const s = error.response?.status;
    const messages = {
      401: "Votre session a expiré.",
      403: "Vous n’êtes pas autorisé à effectuer cette action.",
      404: "La ressource demandée est introuvable.",
      409: "Cette opération entre en conflit avec les données existantes.",
      422: "Les données envoyées sont invalides.",
    };
    return new ServiceError(
      messages[s ?? 0] ?? "Le serveur est momentanément indisponible.",
      s,
      error.response?.data?.errors,
    );
  }
  return new ServiceError(
    error instanceof Error
      ? error.message
      : "Une erreur inattendue est survenue.",
  );
};

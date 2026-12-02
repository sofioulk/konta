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
      419: "Votre session a expiré. Reconnectez-vous.",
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

// Laravel may return snake_case keys and dotted array paths for nested lines.
export const lireErreurFormulaire = (error, alias = {}) => {
  const translated = traduireErreur(error);
  const champs = Object.create(null);
  const details = [];
  if (translated.statut === 422 && translated.champs) {
    for (const [field, values] of Object.entries(translated.champs)) {
      const key = field
        .split(".")
        .map((segment) => {
          const normalized = segment.replace(/_([a-z])/g, (_, c) =>
            c.toUpperCase(),
          );
          return alias[segment] ?? alias[normalized] ?? normalized;
        })
        .join(".");
      const messages = (Array.isArray(values) ? values : [values]).filter(
        (value) => typeof value === "string" && value.trim(),
      );
      if (!messages.length) continue;
      const message = messages.join(" ");
      champs[key] = champs[key] ? `${champs[key]} ${message}` : message;
      details.push(message);
    }
  }
  return {
    champs,
    message: details.length ? details.join(" ") : translated.message,
  };
};

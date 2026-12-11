import axios from "axios";
export class ServiceError extends Error {
  statut;
  champs;
  donnees;
  constructor(message, statut, champs, donnees) {
    super(message);
    this.statut = statut;
    this.champs = champs;
    this.donnees = donnees;
  }
}
export const traduireErreur = (error) => {
  if (error instanceof ServiceError) return error;
  if (axios.isAxiosError(error)) {
    const s = error.response?.status;
    const sessionChanged = s === 409 && error.response?.data?.code === "SESSION_CHANGED";
    const conflictMessage = s === 409 && typeof error.response?.data?.message === "string"
      ? error.response.data.message.trim() : "";
    const messages = {
      401: "Votre session a expiré.",
      403: "Vous n’êtes pas autorisé à effectuer cette action.",
      404: "L’élément demandé est introuvable.",
      409: "Cette opération entre en conflit avec les données existantes.",
      419: "Votre session a expiré. Reconnectez-vous.",
      422: "Vérifiez les informations saisies.",
      412: "Cette écriture a été modifiée. Rechargez-la avant de continuer.",
      428: "Actualisez l’écriture pour confirmer sa version.",
      429: "Trop de tentatives. Réessayez plus tard.",
    };
    return new ServiceError(
      sessionChanged
        ? "La session a changé. Vérifiez le compte connecté avant de continuer."
        : conflictMessage
        ? conflictMessage
        : s === undefined
        ? "Connexion au serveur impossible."
        : messages[s] ?? "Le serveur est momentanément indisponible.",
      s,
      error.response?.data?.errors,
      error.response?.data,
    );
  }
  return new ServiceError(
    error instanceof Error
      ? error.message
      : "Une erreur inattendue est survenue.",
  );
};

// Laravel validation errors use request field names and dotted paths for nested lines.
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

import { ServiceError } from "@/services/errors";
import { http } from "./httpClient";

const invalid = (path, reason) =>
  new ServiceError(`Réponse incomplète de ${path} : ${reason}`, 502);

/** Reports need every prior entry, so each endpoint returns one complete array. */
export async function chargerCollection(path) {
  const { data } = await http.get(path);
  return verifierCollection(data, path);
}

export function verifierCollection(data, path) {
  if (!Array.isArray(data))
    throw invalid(path, "une liste complète est requise.");
  const ids = new Set();
  for (const item of data) {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        typeof item.id !== "string" || !/^[1-9][0-9]*$/.test(item.id))
      throw invalid(path, "un élément est dépourvu d’identifiant valide.");
    if (ids.has(item.id))
      throw invalid(path, "un identifiant figure plusieurs fois dans la liste.");
    ids.add(item.id);
  }
  return data;
}

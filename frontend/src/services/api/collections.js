import { ServiceError } from "@/services/errors";
import { http } from "./httpClient";

const invalid = (path, reason) =>
  new ServiceError(`Réponse incomplète de ${path} : ${reason}`, 502);

/** Reports need every prior entry, so each endpoint returns one complete array. */
export async function chargerCollection(path) {
  const { data } = await http.get(path);
  if (!Array.isArray(data))
    throw invalid(path, "une liste complète est requise.");
  const ids = new Set();
  for (const item of data) {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      !(
        (typeof item.id === "string" && item.id.trim()) ||
        (Number.isSafeInteger(item.id) && item.id >= 0)
      )
    )
      throw invalid(path, "un élément est dépourvu d’identifiant valide.");
    const id = String(item.id).trim();
    if (ids.has(id))
      throw invalid(path, "un identifiant figure plusieurs fois dans la liste.");
    ids.add(id);
  }
  return data;
}

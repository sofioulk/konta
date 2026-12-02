import { ServiceError } from "@/services/errors";
import { http } from "./httpClient";

const invalid = (path, reason) =>
  new ServiceError(`Réponse incomplète de ${path} : ${reason}`, 502);

const nonNegativeInteger = (value) => Number.isSafeInteger(value) && value >= 0;

const appendUnique = (target, ids, source, path) => {
  for (const item of source) {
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
      throw invalid(
        path,
        "un identifiant figure plusieurs fois dans la liste.",
      );
    ids.add(id);
    target.push(item);
  }
};

/**
 * A bare array is complete. An enveloped array must either declare itself
 * complete or include Laravel length-aware pagination metadata.
 */
export function lirePageCollection(body, path, expectedPage) {
  if (Array.isArray(body)) {
    if (expectedPage !== 1)
      throw invalid(
        path,
        "une page suivante ne peut pas être une liste brute.",
      );
    return { items: body, pagination: null };
  }
  if (!body || typeof body !== "object" || !Array.isArray(body.data))
    throw invalid(path, "la liste data est absente.");

  const meta = body.meta ?? body;
  if (meta.complete === true) {
    if (
      expectedPage !== 1 ||
      "current_page" in meta ||
      "last_page" in meta ||
      body.links?.next != null ||
      body.next_page_url != null
    )
      throw invalid(path, "une page paginée ne peut pas être complète.");
    return { items: body.data, pagination: null };
  }

  const currentPage = meta.current_page;
  const lastPage = meta.last_page;
  const total = meta.total;
  const perPage = meta.per_page;
  if (
    !Number.isSafeInteger(currentPage) ||
    currentPage !== expectedPage ||
    !Number.isSafeInteger(lastPage) ||
    lastPage < currentPage ||
    !nonNegativeInteger(total) ||
    !Number.isSafeInteger(perPage) ||
    perPage < 1 ||
    lastPage !== Math.max(1, Math.ceil(total / perPage)) ||
    body.data.length > perPage
  )
    throw invalid(path, "métadonnées de pagination absentes ou incohérentes.");

  const hasNext =
    body.links?.next !== undefined || body.next_page_url !== undefined;
  const next = body.links?.next ?? body.next_page_url ?? null;
  if (next !== null && typeof next !== "string")
    throw invalid(path, "lien de page suivante invalide.");
  if (hasNext && Boolean(next) !== currentPage < lastPage)
    throw invalid(path, "lien de page suivante incohérent.");
  return {
    items: body.data,
    pagination: { currentPage, lastPage, total, perPage, next },
  };
}

/** Return a complete collection, or reject before partial data reaches reports. */
export async function chargerCollection(path) {
  const items = [];
  const ids = new Set();
  let expectedLastPage;
  let expectedTotal;
  let expectedPerPage;
  for (let page = 1; ; page += 1) {
    const response =
      page === 1
        ? await http.get(path)
        : await http.get(path, { params: { page } });
    const result = lirePageCollection(response.data, path, page);
    if (!result.pagination) {
      appendUnique(items, ids, result.items, path);
      return items;
    }

    const { lastPage, total, perPage } = result.pagination;
    if (page === 1) {
      expectedLastPage = lastPage;
      expectedTotal = total;
      expectedPerPage = perPage;
    } else if (
      lastPage !== expectedLastPage ||
      total !== expectedTotal ||
      perPage !== expectedPerPage
    ) {
      throw invalid(path, "la collection a changé pendant son chargement.");
    }
    const expectedCount =
      page < lastPage ? perPage : total - perPage * (lastPage - 1);
    if (result.items.length !== expectedCount)
      throw invalid(path, "une page contient un nombre d’éléments incohérent.");
    appendUnique(items, ids, result.items, path);
    if (items.length > expectedTotal)
      throw invalid(path, "le nombre d’éléments dépasse le total annoncé.");
    if (page === expectedLastPage) {
      if (items.length !== expectedTotal)
        throw invalid(path, "des éléments manquent au total annoncé.");
      return items;
    }
  }
}

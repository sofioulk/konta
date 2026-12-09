import { additionnerCentimes } from "@/utils/money";

export function preparerFlux(lignes, comptes) {
  const noeuds = (debit) =>
    lignes
      .filter((l) => (debit ? l.debitCentimes > 0 : l.creditCentimes > 0))
      .map((l) => {
        const c = comptes.find((c) => c.id === l.compteId);
        return {
          id: l.id,
          numero: c?.numeroCompte ?? "",
          libelle: c?.libelleCompte ?? "",
          montantCentimes: debit ? l.debitCentimes : l.creditCentimes,
        };
      });
  return {
    deb: noeuds(true),
    cre: noeuds(false),
    totalCentimes: lignes.reduce((s, l) => additionnerCentimes(s, l.debitCentimes), 0),
  };
}
/** Les valeurs invalides de saisie ne doivent jamais faire planter le rendu. */
export function totaliserSaisie(lignes) {
  let debitCentimes = 0,
    creditCentimes = 0,
    invalide = false;
  for (const l of lignes) {
    if (
      !Number.isSafeInteger(l.debitCentimes) ||
      !Number.isSafeInteger(l.creditCentimes)
    ) {
      invalide = true;
      continue;
    }
    const d = debitCentimes + l.debitCentimes,
      c = creditCentimes + l.creditCentimes;
    if (!Number.isSafeInteger(d) || !Number.isSafeInteger(c)) {
      invalide = true;
      continue;
    }
    debitCentimes = d;
    creditCentimes = c;
  }
  return { debitCentimes, creditCentimes, invalide };
}

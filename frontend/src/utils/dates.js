export const formatDate = (iso) => {
  const [date] = iso.split("T");
  const p = date.split("-");
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
};
export const dateValide = (iso) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
  Number(iso.slice(0, 4)) >= 1900 &&
  Number(iso.slice(0, 4)) <= 2099 &&
  !Number.isNaN(Date.parse(iso)) &&
  new Date(iso).toISOString().slice(0, 10) === iso;
export const joursDansMois = (periode) => {
  const [annee, mois] = periode.split("-").map(Number);
  if (annee < 1900 || annee > 2099 || mois < 1 || mois > 12)
    throw new Error("Période invalide.");
  return new Date(annee, mois, 0).getDate();
};
export const periodLabel = (p) =>
  new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(new Date(p + "-01"))
    .replace(/^./, (x) => x.toUpperCase());
export const dateFrVersIso = (value) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  return m ? m[3] + "-" + m[2] + "-" + m[1] : value;
};

export const formatDate = (iso) => {
  const [date] = iso.split("T");
  const p = date.split("-");
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
};
export const dateValide = (iso) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
  !Number.isNaN(Date.parse(iso)) &&
  new Date(iso).toISOString().slice(0, 10) === iso;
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

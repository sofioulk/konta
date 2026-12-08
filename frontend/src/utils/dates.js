export const formatDate = (iso) => {
  if (typeof iso !== "string") return "";
  if (dateValide(iso))
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const instant = new Date(iso);
  return Number.isNaN(instant.getTime()) ? iso :
    new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Africa/Casablanca", day: "2-digit", month: "2-digit",
      year: "numeric", hour: "2-digit", minute: "2-digit",
    }).format(instant);
};
const leap = (year) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
const days = (year, month) =>
  [31, leap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
export const dateValide = (iso) => {
  if (typeof iso !== "string" || !/^(19|20)\d{2}-\d{2}-\d{2}$/.test(iso)) return false;
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  return month >= 1 && month <= 12 && day >= 1 && day <= days(year, month);
};
export const joursDansMois = (periode) => {
  if (typeof periode !== "string" || !/^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(periode))
    throw new Error("Période invalide.");
  return days(Number(periode.slice(0, 4)), Number(periode.slice(5, 7)));
};
export const periodLabel = (p) => {
  joursDansMois(p);
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(new Date(p + "-01"))
    .replace(/^./, (x) => x.toUpperCase());
};
export const dateFrVersIso = (value) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  return m ? m[3] + "-" + m[2] + "-" + m[1] : value;
};

const entier = (value) => {
  if (!Number.isSafeInteger(value))
    throw new Error("Montant hors limites : centimes entiers requis.");
  return value;
};
export const additionnerCentimes = (total, montant) =>
  entier(entier(total) + entier(montant));
export const formatAmount = (v) =>
  new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(entier(v) / 100)
    .replace(/[\u202f\u00a0]/g, " ");
export const formatMoney = (v) => formatAmount(v) + " DH";
export const dhToCentimes = (value) => {
  const s = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(s)) throw new Error("Montant invalide.");
  const [u, d = ""] = s.split(".");
  return entier(Number(u) * 100 + Number(d.padEnd(2, "0")));
};
export const parseMoneyInput = (v) => {
  if (!v.trim()) return 0;
  try {
    return dhToCentimes(v);
  } catch {
    return null;
  }
};
export const centimesToDhInput = (v) => {
  entier(v);
  return Math.floor(v / 100) + "," + String(v % 100).padStart(2, "0");
};

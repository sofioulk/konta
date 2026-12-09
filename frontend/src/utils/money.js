const MAX = 9007199254740991;
export class MonetaryLimitError extends Error {}
const entier = (value) => {
  if (!Number.isSafeInteger(value) || Math.abs(value) > MAX)
    throw new MonetaryLimitError("Montant hors limites : centimes entiers requis.");
  return value;
};
export const additionnerCentimes = (total, montant) =>
  entier(entier(total) + entier(montant));
export const formatAmount = (v) => {
  const amount = BigInt(entier(v));
  const absolute = amount < 0n ? -amount : amount;
  const whole = Number(absolute / 100n);
  const fraction = String(absolute % 100n).padStart(2, "0");
  return (amount < 0n ? "-" : "") +
    new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 })
      .format(whole).replace(/[\u202f\u00a0]/g, " ") + "," + fraction;
};
export const formatMoney = (v) => formatAmount(v) + " DH";
export const dhToCentimes = (value) => {
  const input = value.trim();
  if (!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[,.]\d{1,2})?$/.test(input))
    throw new Error("Montant invalide.");
  const s = input.replace(/[ \u00a0\u202f]/g, "").replace(",", ".");
  const [u, d = ""] = s.split(".");
  const cents = BigInt(u) * 100n + BigInt(d.padEnd(2, "0") || "0");
  if (cents > BigInt(MAX)) throw new Error("Montant hors limites.");
  return Number(cents);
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
  const amount = BigInt(v);
  const absolute = amount < 0n ? -amount : amount;
  return (amount < 0n ? "-" : "") + String(absolute / 100n) +
    "," + String(absolute % 100n).padStart(2, "0");
};

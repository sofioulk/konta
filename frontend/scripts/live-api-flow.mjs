import assert from "node:assert/strict";
import { requireIsolatedLiveTestTarget } from "./live-test-safety.mjs";

const { apiUrl: base, frontendUrl: origin } = await requireIsolatedLiveTestTarget();
const tag = Date.now().toString(36);

function client() {
  const cookies = new Map();
  async function call(method, path, body) {
    const headers = { Accept: "application/json", Origin: origin, Referer: `${origin}/` };
    if (body) headers["Content-Type"] = "application/json";
    if (cookies.size) headers.Cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    if (!["GET", "HEAD"].includes(method) && cookies.has("XSRF-TOKEN"))
      headers["X-XSRF-TOKEN"] = decodeURIComponent(cookies.get("XSRF-TOKEN"));
    const response = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const i = pair.indexOf("=");
      if (i > 0) cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const value = response.status === 204 ? null : await response.json();
    return { status: response.status, value };
  }
  return { call };
}

const first = client();
assert.equal((await first.call("GET", "/sanctum/csrf-cookie")).status, 204);
const registered = await first.call("POST", "/api/register", {
  name: "Integration One", email: `konta-${tag}-one@example.ma`,
  password: "password123", password_confirmation: "password123",
});
assert.equal(registered.status, 201, JSON.stringify(registered.value));
const userId = registered.value.id;
const accounts = (await first.call("GET", "/api/comptes")).value;
const journals = (await first.call("GET", "/api/journaux")).value;
assert.equal(accounts.length, 8);
assert.equal(journals.length, 5);
const account = Object.fromEntries(accounts.map((item) => [item.numeroCompte, item.id]));
const journal = Object.fromEntries(journals.map((item) => [item.codeJournal, item.id]));
const customAccount = await first.call("POST", "/api/comptes", {
  numeroCompte: "8899", libelleCompte: "Compte temporaire", typeCompte: "Actif",
});
assert.equal(customAccount.status, 201, JSON.stringify(customAccount.value));
assert.equal((await first.call("POST", "/api/comptes", {
  numeroCompte: "8899", libelleCompte: "Doublon", typeCompte: "Actif",
})).status, 422);
const editedAccount = await first.call("PUT", `/api/comptes/${customAccount.value.id}`, {
  numeroCompte: "8899", libelleCompte: "Compte corrigé", typeCompte: "Charges",
});
assert.equal(editedAccount.status, 200, JSON.stringify(editedAccount.value));
assert.equal(editedAccount.value.libelleCompte, "Compte corrigé");
assert.equal((await first.call("GET", "/api/comptes")).value.find(
  (item) => item.id === customAccount.value.id,
).typeCompte, "Charges");
assert.equal((await first.call("DELETE", `/api/comptes/${customAccount.value.id}`)).status, 204);
assert.ok(!(await first.call("GET", "/api/comptes")).value.some(
  (item) => item.id === customAccount.value.id,
));

const makeEntry = (date, reference, lines) => ({
  dateEcriture: date, reference, libelleEcriture: reference, journalId: journal.OD,
  lignes: lines.map(([number, debit, credit]) => ({ compteId: account[number], debitCentimes: debit, creditCentimes: credit })),
});
const opening = await first.call("POST", "/api/ecritures", makeEntry("2026-10-31", "OD-OPEN-" + tag, [
  ["5141", 120000, 0], ["3421", 0, 120000],
]));
assert.equal(opening.status, 201, JSON.stringify(opening.value));
const reversal = await first.call("POST", "/api/ecritures", makeEntry("2026-11-15", "OD-REV-" + tag, [
  ["4455", 500, 0], ["3455", 0, 200], ["5141", 0, 300],
]));
assert.equal(reversal.status, 201, JSON.stringify(reversal.value));
const reloaded = (await first.call("GET", "/api/ecritures")).value;
assert.equal(reloaded.length, 2);
assert.ok(reloaded.some((entry) => entry.id === opening.value.id));
assert.ok(reloaded.some((entry) => entry.id === reversal.value.id));
assert.ok(reloaded.every((entry) => entry.utilisateurId === userId));
const editedEntry = await first.call("PUT", `/api/ecritures/${opening.value.id}`, {
  ...makeEntry("2026-10-31", "OD-OPEN-" + tag, [
    ["5141", 120000, 0], ["3421", 0, 120000],
  ]),
  libelleEcriture: "Ouverture corrigée",
});
assert.equal(editedEntry.status, 200, JSON.stringify(editedEntry.value));
assert.equal((await first.call("GET", `/api/ecritures/${opening.value.id}`)).value.libelleEcriture, "Ouverture corrigée");
assert.equal((await first.call("DELETE", `/api/comptes/${account["5141"]}`)).status, 409);
assert.equal((await first.call("PUT", `/api/comptes/${account["5141"]}`, {
  numeroCompte: "9999", libelleCompte: "Banque", typeCompte: "Trésorerie",
})).status, 422);

const bankOpening = reloaded.filter((entry) => entry.dateEcriture < "2026-11-01")
  .flatMap((entry) => entry.lignes).filter((line) => line.compteId === account["5141"])
  .reduce((sum, line) => sum + line.debitCentimes - line.creditCentimes, 0);
assert.equal(bankOpening, 120000);
const november = reloaded.filter((entry) => entry.dateEcriture >= "2026-11-01" && entry.dateEcriture <= "2026-11-30");
assert.equal(november.reduce((sum, entry) => sum + entry.lignes.reduce((s, line) => s + line.debitCentimes, 0), 0), 500);
assert.equal(november.reduce((sum, entry) => sum + entry.lignes.reduce((s, line) => s + line.creditCentimes, 0), 0), 500);
const invalid = await first.call("POST", "/api/ecritures", makeEntry("2026-11-16", "OD-BAD-" + tag, [
  ["5141", 100, 0], ["3421", 0, 99],
]));
assert.equal(invalid.status, 422);
assert.ok(invalid.value.errors.equilibre);

const period = { periodeDebut: "2026-11-01", periodeFin: "2026-11-30" };
const snapshot = await first.call("POST", "/api/declarations-tva", { ...period, montantNetCentimes: 999999 });
assert.equal(snapshot.status, 201, JSON.stringify(snapshot.value));
assert.equal(snapshot.value.tvaCollecteeCentimes, -500);
assert.equal(snapshot.value.tvaDeductibleCentimes, -200);
assert.equal(snapshot.value.montantNetCentimes, -300);
assert.equal((await first.call("DELETE", `/api/ecritures/${reversal.value.id}`)).status, 204);
assert.equal((await first.call("GET", "/api/declarations-tva")).value[0].montantNetCentimes, -300);
const profile = await first.call("PATCH", "/api/user", {
  nom: "Integration Updated", email: `konta-${tag}-one@example.ma`,
});
assert.equal(profile.status, 200, JSON.stringify(profile.value));
assert.equal((await first.call("GET", "/api/user")).value.nom, "Integration Updated");
assert.equal((await first.call("POST", "/api/logout")).status, 204);
assert.equal((await first.call("GET", "/api/user")).status, 401);
await first.call("GET", "/sanctum/csrf-cookie");
assert.equal((await first.call("POST", "/api/login", {
  email: `konta-${tag}-one@example.ma`, password: "password123",
})).status, 200);
assert.equal((await first.call("GET", "/api/ecritures")).value.length, 1);

const second = client();
await second.call("GET", "/sanctum/csrf-cookie");
const secondRegistration = await second.call("POST", "/api/register", {
  name: "Integration Two", email: `konta-${tag}-two@example.ma`,
  password: "password123", password_confirmation: "password123",
});
assert.equal(secondRegistration.status, 201, JSON.stringify(secondRegistration.value));
assert.deepEqual((await second.call("GET", "/api/ecritures")).value, []);
assert.deepEqual((await second.call("GET", "/api/declarations-tva")).value, []);
assert.equal((await second.call("GET", `/api/ecritures/${opening.value.id}`)).status, 404);
assert.equal((await second.call("DELETE", `/api/ecritures/${opening.value.id}`)).status, 404);
assert.equal((await second.call("DELETE", `/api/comptes/${account["5141"]}`)).status, 404);
assert.equal((await second.call("PUT", `/api/ecritures/${opening.value.id}`, makeEntry("2026-10-31", "OD-INTRUDE", [
  ["5141", 120000, 0], ["3421", 0, 120000],
]))).status, 404);
console.log("Live API flow passed: cookies, auth/profile, account and entry CRUD, persistence, opening balance, balance, VAT reversal and freeze, validation, user isolation.");

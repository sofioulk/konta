// Fictional accounting records used only by pure domain tests.
export const comptesDemo = [
  ["3421", "Clients", "Actif"],
  ["4411", "Fournisseurs", "Passif"],
  ["7111", "Ventes de marchandises", "Produits"],
  ["6111", "Achats de marchandises", "Charges"],
  ["4455", "TVA facturée", "Passif"],
  ["3455", "TVA récupérable", "Actif"],
  ["5141", "Banque", "Trésorerie"],
  ["5161", "Caisse", "Trésorerie"],
].map(([n, l, t]) => ({
  id: `c${n}`,
  numeroCompte: n,
  libelleCompte: l,
  typeCompte: t,
}));
export const journauxDemo = [
  ["AC", "Achats", "Achats"],
  ["VE", "Ventes", "Ventes"],
  ["BQ", "Banque", "Trésorerie"],
  ["CA", "Caisse", "Trésorerie"],
  ["OD", "Opérations diverses", "Général"],
].map(([c, l, t]) => ({
  id: `j${c}`,
  codeJournal: c,
  libelleJournal: l,
  typeJournal: t,
}));
export const ecrituresDemo = [
  {
    id: "e1",
    dateEcriture: "2026-11-05",
    referencePiece: "F-2026-118",
    numeroEcriture: 1,
    datePiece: "2026-11-05",
    validatedAt: "2026-11-05T12:00:00Z",
    contrepassationDeId: null,
    revision: "fixture-1",
    libelleEcriture: "Facture F-2026-118 — Riad Distribution",
    journalId: "jVE",
    utilisateurId: "u1",
    lignes: [
      {
        id: "l1",
        compteId: "c3421",
        debitCentimes: 120000,
        creditCentimes: 0,
        ordre: 1,
      },
      {
        id: "l2",
        compteId: "c7111",
        debitCentimes: 0,
        creditCentimes: 100000,
        ordre: 2,
      },
      {
        id: "l3",
        compteId: "c4455",
        debitCentimes: 0,
        creditCentimes: 20000,
        ordre: 3,
      },
    ],
  },
  {
    id: "e2",
    dateEcriture: "2026-11-08",
    referencePiece: "F-2026-119",
    numeroEcriture: 1,
    datePiece: "2026-11-08",
    validatedAt: "2026-11-08T12:00:00Z",
    contrepassationDeId: null,
    revision: "fixture-2",
    libelleEcriture: "Facture fournisseur — Souss Négoce",
    journalId: "jAC",
    utilisateurId: "u1",
    lignes: [
      {
        id: "l4",
        compteId: "c6111",
        debitCentimes: 50000,
        creditCentimes: 0,
        ordre: 1,
      },
      {
        id: "l5",
        compteId: "c3455",
        debitCentimes: 10000,
        creditCentimes: 0,
        ordre: 2,
      },
      {
        id: "l6",
        compteId: "c4411",
        debitCentimes: 0,
        creditCentimes: 60000,
        ordre: 3,
      },
    ],
  },
];

// Six validated, fictional movements spanning November and December 2026.
const mouvementsReference = [
  ["2026-11-01", "OD", 1, [["5141", 200000, 0], ["5161", 50000, 0], ["1117", 0, 250000]]],
  ["2026-11-30", "AC", 1, [["6111", 60000, 0], ["3455", 12000, 0], ["4411", 0, 72000]]],
  ["2026-12-01", "VE", 1, [["3421", 120000, 0], ["7111", 0, 100000], ["4455", 0, 20000]]],
  ["2026-12-05", "BQ", 1, [["5141", 120000, 0], ["3421", 0, 120000]]],
  ["2026-12-10", "BQ", 2, [["4411", 72000, 0], ["5141", 0, 72000]]],
  ["2026-12-15", "BQ", 3, [["5141", 10000, 0], ["5161", 0, 10000]]],
];
export const comptesReference = [
  ...comptesDemo,
  { id: "c1117", numeroCompte: "1117", libelleCompte: "Capital", typeCompte: "Financement permanent" },
];
export const ecrituresReference = mouvementsReference.map(([dateEcriture, code, numeroEcriture, lignes], index) => ({
  id: String(index + 1), utilisateurId: "u1", journalId: `j${code}`,
  dateEcriture, datePiece: dateEcriture, referencePiece: `REF-${index + 1}`,
  libelleEcriture: `Mouvement fictif ${index + 1}`, numeroEcriture,
  validatedAt: `${dateEcriture}T12:00:00Z`, contrepassationDeId: null,
  lignes: lignes.map(([numero, debitCentimes, creditCentimes], position) => ({
    id: String(index * 10 + position + 1), compteId: `c${numero}`,
    debitCentimes, creditCentimes, ordre: position + 1,
  })),
}));

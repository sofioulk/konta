export const utilisateurDemo = {
  id: "u1",
  nom: "Karim Benali",
  email: "karim.benali@konta.ma",
};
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
    reference: "VE-2026-001",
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
    reference: "AC-2026-001",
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
export const configurationDemo = {
  entreprise: "Atlas Négoce SARL",
  dateInitiale: "2026-11-13",
  periodeInitiale: "2026-11",
  identifiants: { email: utilisateurDemo.email, motDePasse: "demo1234" },
};

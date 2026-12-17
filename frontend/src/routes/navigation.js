import {
  BookOpen, BookText, LayoutDashboard, Library, PenLine, Receipt, Scale, ScrollText,
} from "lucide-react";

export const mainNavigation = [
  { to: "/", label: "Tableau de bord", Icon: LayoutDashboard, group: "Pilotage" },
  { to: "/comptes", label: "Plan comptable", Icon: Library, group: "Référentiels" },
  { to: "/journaux", label: "Journaux", Icon: BookOpen, group: "Référentiels" },
  { to: "/ecritures", label: "Écritures", Icon: PenLine, group: "Saisie" },
  { to: "/journal-comptable", label: "Journal comptable", Icon: ScrollText, group: "États" },
  { to: "/grand-livre", label: "Grand livre", Icon: BookText, group: "États" },
  { to: "/balance-generale", label: "Balance", searchLabel: "Balance générale", Icon: Scale, group: "États" },
  { to: "/tva", label: "TVA", Icon: Receipt, group: "Fiscalité" },
];

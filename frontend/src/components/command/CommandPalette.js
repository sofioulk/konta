import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { useData } from "@/context/DataContext";
import { useTheme } from "@/context/ThemeContext";
import { Dialog } from "@/components/ui/Dialog";
const routes = [
  ["Créer une écriture", "/ecritures/nouvelle"],
  ["Tableau de bord", "/"],
  ["Plan comptable", "/comptes"],
  ["Journaux", "/journaux"],
  ["Écritures", "/ecritures"],
  ["Journal comptable", "/journal-comptable"],
  ["Grand livre", "/grand-livre"],
  ["Balance générale", "/balance-generale"],
  ["TVA", "/tva"],
  ["Paramètres", "/parametres"],
];
export function CommandPalette({ fermer }) {
  const [q, setQ] = useState(""),
    [i, setI] = useState(0),
    nav = useNavigate(),
    { toggle } = useTheme(),
    { comptes, ecritures } = useData(),
    items = useMemo(
      () =>
        [
          ["Basculer le thème", "#theme"],
          ...routes,
          ...comptes.map((c) => [
            c.numeroCompte + " — " + c.libelleCompte,
            "/grand-livre?compte=" + c.id,
          ]),
          ...ecritures.map((e) => [
            e.reference,
            "/ecritures/" + e.id + "/modifier",
          ]),
        ].filter((x) =>
          x[0].toLocaleLowerCase("fr").includes(q.toLocaleLowerCase("fr")),
        ),
      [q, comptes, ecritures],
    );
  const go = (to) => {
    if (to === "#theme") toggle();
    else nav(to);
    fermer();
  };
  return (
    <Dialog
      titre="Palette de commandes"
      fermer={fermer}
      className="command-dialog"
    >
      <div className="command-search">
        <Search size={18} />
        <input
          autoFocus
          className="input"
          role="combobox"
          aria-label="Rechercher une commande"
          aria-expanded="true"
          aria-controls="command-results"
          aria-activedescendant={items[i] ? "command-" + i : undefined}
          value={q}
          placeholder="Rechercher un compte, une écriture, un écran…"
          onChange={(e) => {
            setQ(e.target.value);
            setI(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setI((v) => Math.min(items.length - 1, v + 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setI((v) => Math.max(0, v - 1));
            }
            if (e.key === "Enter" && items[i]) {
              e.preventDefault();
              go(items[i][1]);
            }
          }}
        />
      </div>
      <div className="command-list" role="listbox" id="command-results">
        {items.map(([label, to], n) => (
          <button
            id={"command-" + n}
            role="option"
            aria-selected={i === n}
            key={label + to}
            className={"command-item " + (i === n ? "active" : "")}
            onClick={() => go(to)}
            onMouseEnter={() => setI(n)}
          >
            {label}
          </button>
        ))}
        {!items.length && <p className="empty">Aucun résultat.</p>}
      </div>
      <small className="muted">
        ↑ ↓ Naviguer · Entrée Ouvrir · Échap Fermer
      </small>
    </Dialog>
  );
}

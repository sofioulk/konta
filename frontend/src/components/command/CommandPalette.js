import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { useData } from "@/context/DataContext";
import { useTheme } from "@/context/ThemeContext";
import { Dialog } from "@/components/ui/Dialog";
import { libelleRechercheEcriture } from "@/domain/selectors";
import { normaliserRecherche } from "@/utils/search";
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
  const listRef = useRef(null);
  const [q, setQ] = useState(""),
    [i, setI] = useState(0),
    nav = useNavigate(),
    { toggle } = useTheme(),
    { comptes, ecritures, journaux } = useData(),
    search = normaliserRecherche(q),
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
            libelleRechercheEcriture(e, journaux.find((journal) => journal.id === e.journalId)),
            e.validatedAt === null
              ? "/ecritures/" + e.id + "/modifier" : "/ecritures?detail=" + e.id,
          ]),
        ].filter((x) =>
          normaliserRecherche(x[0]).includes(search),
        ),
      [search, comptes, ecritures, journaux],
    );
  const go = (to) => {
    if (to === "#theme") toggle();
    else nav(to);
    fermer();
  };
  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [i, items.length]);
  return (
    <Dialog
      titre="Recherche rapide"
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
          aria-describedby="command-instructions"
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
              setI((v) => items.length ? Math.min(items.length - 1, v + 1) : 0);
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
      <div
        ref={listRef}
        className="command-list"
        role="listbox"
        id="command-results"
      >
        {items.map(([label, to], n) => (
          <button
            id={"command-" + n}
            role="option"
            aria-selected={i === n}
            tabIndex={-1}
            key={label + to}
            className={"command-item " + (i === n ? "active" : "")}
            onClick={() => go(to)}
            onMouseEnter={() => setI(n)}
          >
            {label}
          </button>
        ))}
      </div>
      {!items.length && <p className="empty" role="status">Aucun résultat.</p>}
      <small id="command-instructions" className="muted">
        ↑/↓ : naviguer · Entrée : ouvrir · Échap : fermer
      </small>
    </Dialog>
  );
}

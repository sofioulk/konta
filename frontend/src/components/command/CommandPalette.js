import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { useData } from "@/context/DataContext";
import { useTheme } from "@/context/ThemeContext";
import { Dialog } from "@/components/ui/Dialog";
import { libelleRechercheEcriture } from "@/domain/selectors";
import { normaliserRecherche } from "@/utils/search";
import { mainNavigation } from "@/routes/navigation";
const quickRoutes = [
  ["Créer une écriture", "/ecritures/nouvelle"],
  ...mainNavigation.map(({ label, searchLabel, to }) => [searchLabel ?? label, to]),
  ["Paramètres", "/parametres"],
];
export function CommandPalette({ fermer }) {
  const listRef = useRef(null);
  const [query, setQuery] = useState(""),
    [activeIndex, setActiveIndex] = useState(0),
    navigate = useNavigate(),
    { toggle } = useTheme(),
    { comptes, ecritures, journaux } = useData(),
    search = normaliserRecherche(query),
    items = useMemo(
      () =>
        [
          ["Basculer le thème", "#theme"],
          ...quickRoutes,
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
    else navigate(to);
    fermer();
  };
  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, items.length]);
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
          aria-activedescendant={items[activeIndex] ? "command-" + activeIndex : undefined}
          value={query}
          placeholder="Rechercher un compte, une écriture, un écran…"
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((index) => items.length ? Math.min(items.length - 1, index + 1) : 0);
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((index) => Math.max(0, index - 1));
            }
            if (e.key === "Enter" && items[activeIndex]) {
              e.preventDefault();
              go(items[activeIndex][1]);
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
            type="button"
            id={"command-" + n}
            role="option"
            aria-selected={activeIndex === n}
            tabIndex={-1}
            key={label + to}
            className={"command-item " + (activeIndex === n ? "active" : "")}
            onClick={() => go(to)}
            onMouseEnter={() => setActiveIndex(n)}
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

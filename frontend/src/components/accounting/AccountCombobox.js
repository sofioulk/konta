import { useEffect, useId, useRef, useState } from "react";
import { normaliserRecherche } from "@/utils/search";
export function AccountCombobox({
  comptes,
  value,
  onChange,
  label,
  error,
  errorId,
}) {
  const id = useId(),
    listRef = useRef(null),
    [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [active, setActive] = useState(0);
  const selected = comptes.find((c) => c.id === value);
  const selectedLabel = selected
    ? selected.numeroCompte + " — " + selected.libelleCompte
    : "";
  const search = normaliserRecherche(query);
  const options = comptes
    .filter((c) =>
      normaliserRecherche(c.numeroCompte + " " + c.libelleCompte)
        .includes(search),
    )
    .sort((a, b) => a.numeroCompte.localeCompare(b.numeroCompte));
  useEffect(() => {
    if (open)
      listRef.current
        ?.querySelector('[aria-selected="true"]')
        ?.scrollIntoView({ block: "nearest" });
  }, [open, active, options.length]);
  const pick = (c) => {
    onChange(c.id);
    setOpen(false);
    setQuery("");
    setActive(0);
  };
  return (
    <div className="account-combobox">
      <input
        className="input"
        role="combobox"
        aria-label={label}
        aria-invalid={Boolean(error)}
        aria-describedby={[id + "-instructions", error ? errorId : null].filter(Boolean).join(" ")}
        aria-expanded={open}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={
          open && options[active] ? id + "-" + active : undefined
        }
        value={open ? query : selectedLabel}
        title={selectedLabel}
        placeholder="Rechercher un compte…"
        onFocus={(e) => {
          setOpen(true);
          setQuery("");
          setActive(0);
          e.target.select();
        }}
        onClick={() => {
          if (!open) { setQuery(""); setActive(0); setOpen(true); }
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onBlur={() => { setOpen(false); setQuery(""); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            setOpen(false);
            setQuery("");
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
            setActive((n) =>
              Math.max(
                0,
                Math.min(
                  options.length - 1,
                  n + (e.key === "ArrowDown" ? 1 : -1),
                ),
              ),
            );
          }
          if (e.key === "Enter" && open) {
            e.preventDefault();
            if (options[active]) pick(options[active]);
          }
        }}
      />
      <span id={id + "-instructions"} className="sr-only">
        Flèches haut et bas pour parcourir les comptes, Entrée pour sélectionner, Échap pour fermer.
      </span>
      {error && (
        <small id={errorId} className="field-error">
          {error}
        </small>
      )}
      {open && (
        <div
          ref={listRef}
          id={id}
          role="listbox"
          aria-label={label}
          className="account-options glass"
        >
          {options.length ? (
            options.map((c, i) => (
              <button
                type="button"
                role="option"
                id={id + "-" + i}
                aria-selected={i === active}
                key={c.id}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(c)}
                onMouseEnter={() => setActive(i)}
              >
                <strong className="mono">{c.numeroCompte}</strong>
                <span>{c.libelleCompte}</span>
                <small className="muted">{c.typeCompte}</small>
              </button>
            ))
          ) : (
            <p className="muted" aria-hidden="true">Aucun compte trouvé.</p>
          )}
        </div>
      )}
      {open && !options.length && <span role="status" className="sr-only">Aucun compte trouvé.</span>}
    </div>
  );
}

import { useId, useState } from "react";
export function AccountCombobox({ comptes, value, onChange, label }) {
  const id = useId(),
    [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [active, setActive] = useState(0);
  const selected = comptes.find((c) => c.id === value);
  const options = comptes
    .filter((c) =>
      (c.numeroCompte + " " + c.libelleCompte)
        .toLocaleLowerCase("fr")
        .includes(query.toLocaleLowerCase("fr")),
    )
    .sort((a, b) => a.numeroCompte.localeCompare(b.numeroCompte));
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
        aria-expanded={open}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={
          open && options[active] ? id + "-" + active : undefined
        }
        value={
          open
            ? query
            : selected
              ? selected.numeroCompte + " — " + selected.libelleCompte
              : ""
        }
        placeholder="Rechercher un compte…"
        onFocus={() => {
          setOpen(true);
          setQuery("");
          setActive(0);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
          onChange("");
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            setOpen(false);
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
      {open && (
        <div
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
            <p className="muted">Aucun compte trouvé.</p>
          )}
        </div>
      )}
    </div>
  );
}

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { normaliserRecherche } from "@/utils/search";
import { accountDropdownPosition } from "./accountDropdownPosition";
import "./account-combobox.css";
export function AccountCombobox({
  comptes,
  value,
  onChange,
  label,
  error,
  errorId,
  disabled = false,
}) {
  const id = useId(),
    listRef = useRef(null),
    [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const [position, setPosition] = useState(null);
  const menuReady = open && position !== null && !disabled;
  useLayoutEffect(() => {
    if (!open || disabled) return;
    const update = () => {
      const viewport = window.visualViewport;
      setPosition(accountDropdownPosition(inputRef.current.getBoundingClientRect(), {
        width: viewport?.width ?? document.documentElement.clientWidth,
        height: viewport?.height ?? window.innerHeight,
        left: viewport?.offsetLeft ?? 0,
        top: viewport?.offsetTop ?? 0,
      }));
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    const observer = new ResizeObserver(update);
    observer.observe(inputRef.current);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [open, disabled]);
  useEffect(() => {
    if (disabled) { setOpen(false); setPosition(null); }
  }, [disabled]);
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
    if (menuReady)
      listRef.current
        ?.querySelector('[aria-selected="true"]')
        ?.scrollIntoView({ block: "nearest" });
  }, [menuReady, active, options.length]);
  const pick = (c) => {
    if (disabled) return;
    onChange(c.id);
    setOpen(false);
    setQuery("");
    setActive(0);
  };
  return (
    <div className="account-combobox">
      <span className="entry-account-label muted" aria-hidden="true">Compte</span>
      <input
        ref={inputRef}
        className="input"
        role="combobox"
        disabled={disabled}
        aria-label={label}
        aria-invalid={Boolean(error)}
        aria-describedby={[id + "-instructions", error ? errorId : null].filter(Boolean).join(" ")}
        aria-expanded={open && !disabled}
        aria-controls={open && position && !disabled ? id : undefined}
        aria-autocomplete="list"
        aria-activedescendant={
          open && position && !disabled && options[active] ? id + "-" + active : undefined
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
      {open && position && !disabled && createPortal(
        <div
          ref={listRef}
          id={id}
          role="listbox"
          aria-label={label}
          className="entry-account-options"
          style={position}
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
                disabled={disabled}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(c)}
                onMouseEnter={() => setActive(i)}
              >
                <strong className="mono">{c.numeroCompte}</strong>
                <span className="account-option-details">
                  <span className="account-option-name">{c.libelleCompte}</span>
                  <small className="muted">{c.typeCompte}</small>
                </span>
              </button>
            ))
          ) : (
            <p className="muted" aria-hidden="true">Aucun compte trouvé.</p>
          )}
        </div>, document.body
      )}
      {open && !disabled && !options.length && <span role="status" className="sr-only">Aucun compte trouvé.</span>}
    </div>
  );
}

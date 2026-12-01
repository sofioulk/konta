import { useEffect, useRef } from "react";
import { X } from "lucide-react";
export function Dialog({ titre, fermer, children, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current,
      previous = document.activeElement;
    el?.showModal();
    return () => {
      el?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"dialog glass " + className}
      aria-label={titre}
      onCancel={(e) => {
        e.preventDefault();
        fermer();
      }}
    >
      <header className="row-between">
        <h2>{titre}</h2>
        <button
          type="button"
          className="icon-btn"
          aria-label="Fermer"
          onClick={fermer}
        >
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

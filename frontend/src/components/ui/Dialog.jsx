import { useEffect, useRef } from "react";
import { X } from "lucide-react";
export function Dialog({ titre, fermer, children, className = "", suspendu = false, fermetureBloquee = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current,
      previous = document.activeElement;
    if (!suspendu) el?.showModal();
    else el?.close();
    return () => {
      el?.close();
      if (previous?.isConnected && !previous.closest("[inert]")) previous.focus();
    };
  }, [suspendu]);
  return (
    <dialog
      ref={ref}
      className={"dialog glass " + className}
      aria-label={titre}
      onCancel={(e) => {
        e.preventDefault();
        if (!fermetureBloquee) fermer();
      }}
    >
      <header className="row-between">
        <h2>{titre}</h2>
        <button
          type="button"
          className="icon-btn"
          aria-label="Fermer"
          disabled={fermetureBloquee}
          onClick={fermer}
        >
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

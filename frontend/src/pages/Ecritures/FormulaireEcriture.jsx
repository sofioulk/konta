import { useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { useData } from "@/context/DataContext";
import { EntryForm } from "@/components/accounting/EntryForm";
import { StateView } from "@/components/ui/StateView";
export default function FormulaireEcriture({ reverse = false }) {
  const { id } = useParams(),
    d = useData(),
    existing = d.ecritures.find((e) => e.id === id);
  const opened = useRef({ id: null, reverse: null, ready: false, entry: null, reversalId: null });
  if (d.fraicheur === "fresh" && (!opened.current.ready || opened.current.id !== id || opened.current.reverse !== reverse))
    opened.current = { id, reverse, ready: true, entry: existing,
      reversalId: reverse ? d.ecritures.find((entry) => entry.contrepassationDeId === id)?.id : null };
  if (!opened.current.ready || opened.current.id !== id)
    return <StateView chargement={d.chargement || d.actualisation || d.fraicheur === "loading"}
      erreur={d.erreurActualisation || d.erreur || "Actualisez le registre avant d’ouvrir cette écriture."} />;
  if (id && !opened.current.entry)
    return (
      <div className="error" role="alert">
        Écriture introuvable.
      </div>
    );
  if (reverse && opened.current.entry?.validatedAt === null)
    return <div className="error" role="alert">Seule une écriture validée peut être contrepassée.</div>;
  if (reverse && opened.current.reversalId)
    return <div className="error" role="alert">Une contrepassation directe existe déjà.
      <Link to={`/ecritures?detail=${opened.current.reversalId}`}>Voir la contrepassation</Link>
    </div>;
  if (!reverse && opened.current.entry?.validatedAt !== null && opened.current.entry)
    return <div className="error" role="alert">Cette écriture est consultable en lecture seule. <Link to="/ecritures">Retour aux écritures</Link></div>;
  return <EntryForm key={`${reverse ? "reverse" : id ? "edit" : "new"}:${id ?? ""}`} existing={opened.current.entry}
    currentEntry={existing} mode={reverse ? "reverse" : id ? "edit" : "create"} />;
}

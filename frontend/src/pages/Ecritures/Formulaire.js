import { useParams } from "react-router-dom";
import { useData } from "@/context/DataContext";
import { EntryForm } from "@/components/accounting/EntryForm";
export default function Formulaire() {
  const { id } = useParams(),
    d = useData(),
    existing = d.ecritures.find((e) => e.id === id);
  if (id && !existing)
    return (
      <div className="error" role="alert">
        Écriture introuvable.
      </div>
    );
  return <EntryForm key={id ?? "new"} existing={existing} />;
}

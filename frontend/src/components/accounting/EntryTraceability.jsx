import { contrepassationDirecte, numeroDefinitif } from "@/domain/selectors";
import { formatDate } from "@/utils/dates";

// Reports supply the full validated register, including counterparts outside the period.
export function EntryTraceability({ entry, validatedEntries, journals, bounds, className = "muted block" }) {
  const original = validatedEntries.find((item) => item.id === entry.contrepassationDeId);
  const reversal = contrepassationDirecte(entry, validatedEntries);
  return (
    <>
      <small className={className}>Date de pièce : {formatDate(entry.datePiece)}</small>
      {[
        { label: "Contrepassation de", entry: original },
        { label: "Contrepassation validée", entry: reversal },
      ].filter(({ entry }) => entry).map(({ label, entry }) => (
        <small className={className} key={label}>
          {label} : {numeroDefinitif(entry, journals.find((item) => item.id === entry.journalId))}
          {" · "}{formatDate(entry.dateEcriture)}
          {(entry.dateEcriture < bounds.debut || entry.dateEcriture > bounds.fin) && " · hors période"}
        </small>
      ))}
    </>
  );
}

import { Calendar } from "lucide-react";
import { dateFrVersIso, dateValide, formatDate } from "@/utils/dates";
export function DateInput({ id, value, onChange, errorId, descriptionId, invalid = false, label = "Date", calendarLabel = "Choisir une date dans le calendrier" }) {
  return (
    <div className="date-input">
      <input
        id={id}
        className="input"
        type="text"
        aria-label={label}
        aria-invalid={invalid}
        aria-describedby={[descriptionId, invalid ? errorId : null].filter(Boolean).join(" ") || undefined}
        inputMode="numeric"
        placeholder="JJ/MM/AAAA"
        value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(value) : value}
        onChange={(e) => onChange(dateFrVersIso(e.target.value))}
      />
      <Calendar size={15} aria-hidden />
      <input
        className="native-date-picker"
        type="date"
        min="1900-01-01"
        max="2099-12-31"
        aria-label={calendarLabel}
        aria-describedby={descriptionId}
        value={dateValide(value) ? value : ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

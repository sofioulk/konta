import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PeriodProvider, periodeVersBornes, usePeriod } from "./PeriodContext";

vi.mock("./AuthContext", () => ({ useAuth: () => ({ utilisateur: { id: "7" } }) }));

afterEach(() => vi.useRealTimers());

it("initializes the period from the current Casablanca month", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-31T23:30:00Z"));
  let period;
  function Capture() { period = usePeriod(); return null; }
  renderToStaticMarkup(<PeriodProvider><Capture /></PeriodProvider>);
  expect(period.periode).toBe("2027-01");
  expect(period.setPeriode("2027-00")).toBe(false);
  expect(period.setPeriode("1899-12")).toBe(false);
  expect(period.setPeriode("2100-01")).toBe(false);
  expect(period.setPeriode("2024-02")).toBe(true);
});

it("uses exact month ends, including leap years", () => {
  expect(periodeVersBornes("2024-02")).toEqual({ debut: "2024-02-01", fin: "2024-02-29" });
  expect(periodeVersBornes("2025-02")).toEqual({ debut: "2025-02-01", fin: "2025-02-28" });
  expect(() => periodeVersBornes("2025-13")).toThrow("Période invalide");
});

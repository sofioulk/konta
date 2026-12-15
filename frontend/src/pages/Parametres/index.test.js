import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Parametres from "./index";
import { AppShell } from "@/components/layout/AppShell";

const fixture = vi.hoisted(() => ({
  theme: "dark",
  setPeriode: vi.fn(),
  auth: {
    utilisateur: { id: "7", nom: "Sofia Oulkatab", email: "sofia@example.invalid", nomEntreprise: "Société exemple" },
    profilEnCours: false,
    modifierProfil: vi.fn(),
  },
}));
vi.mock("@/context/ThemeContext", () => ({
  useTheme: () => ({ theme: fixture.theme, toggle: vi.fn() }),
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => fixture.auth }));
vi.mock("@/context/PeriodContext", () => ({
  usePeriod: () => ({ periode: "2026-12", erreurPeriode: "", setPeriode: fixture.setPeriode }),
}));
vi.mock("@/context/DataContext", () => ({ useData: () => ({ fraicheur: "fresh" }) }));
vi.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

beforeEach(() => {
  vi.stubGlobal("innerWidth", 1440);
  fixture.auth.profilEnCours = false;
  fixture.setPeriode.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("settings presentation", () => {
  it.each(["light", "dark"])("keeps accessible profile information and the selected theme in %s mode", (theme) => {
    fixture.theme = theme;
    const html = renderToStaticMarkup(createElement(Parametres));
    const radios = [...html.matchAll(/<button[^>]*role="radio"[\s\S]*?<\/button>/g)].map((match) => match[0]);
    expect(radios).toHaveLength(2);
    const checked = radios.filter((radio) => radio.includes('aria-checked="true"'));
    expect(checked).toHaveLength(1);
    expect(checked[0]).toContain('tabindex="0"');
    expect(checked[0]).toContain(theme === "light" ? "Clair" : "Sombre");
    expect(html).toContain('aria-labelledby="profile-heading"');
    expect(html).toMatch(/<input[^>]*aria-label="Adresse e-mail"[^>]*readOnly=""/);
    expect(html).toContain("Lecture seule");
    expect(html).toContain('<small id="profile-name-help" class="sr-only">');
    expect(html).toContain('<small id="profile-company-help" class="sr-only">');
    expect(html).not.toContain('class="field-error"');
    expect(html).toContain('<div class="settings-side"><section');
    expect(html).toContain('id="reference-heading">Référentiel comptable</h2>');
    expect(html).toContain("Inspiré du CGNC");
  });

  it("preserves the profile update lock without disabling read-only email information", () => {
    fixture.auth.profilEnCours = true;
    const html = renderToStaticMarkup(createElement(Parametres));
    expect(html).toMatch(/<input[^>]*aria-label="Nom complet"[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Enregistrement…/);
    const email = html.match(/<input[^>]*aria-label="Adresse e-mail"[^>]*>/)[0];
    expect(email).not.toContain("disabled");
  });

  it.each(["/parametres", "/parametres/", "/balance-generale"])("shows the period only on accounting pages (%s)", (path) => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(AppShell)));
    expect(html.includes('aria-label="Période"')).toBe(path === "/balance-generale");
    expect(html.includes('aria-label="Année"')).toBe(path === "/balance-generale");
    expect(html).toContain('aria-label="Fil d’Ariane"');
    expect(fixture.setPeriode).not.toHaveBeenCalled();
  });
});

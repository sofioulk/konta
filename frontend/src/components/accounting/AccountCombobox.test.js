import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountCombobox } from "./AccountCombobox";

const hooks = vi.hoisted(() => ({ cursor: 0, values: [] }));
vi.mock("react", async (original) => ({
  ...await original(),
  useId: () => "account-test",
  useRef: () => ({ current: null }),
  useEffect: () => {},
  useLayoutEffect: () => {},
  useState: (initial) => {
    const index = hooks.cursor++;
    if (!(index in hooks.values)) hooks.values[index] = index === 3
      ? { left: 12, top: 100, width: 296, maxHeight: 300 } : initial;
    return [hooks.values[index], (next) => {
      hooks.values[index] = typeof next === "function" ? next(hooks.values[index]) : next;
    }];
  },
}));
vi.mock("react-dom", async (original) => ({ ...await original(), createPortal: (children) => children }));

const comptes = [
  { id: "1", numeroCompte: "1111", libelleCompte: "Capital social", typeCompte: "Financement permanent" },
  { id: "2", numeroCompte: "3421", libelleCompte: "Clients — " + "Créances commerciales à long terme ".repeat(7), typeCompte: "Actif" },
];
const props = { comptes, value: "", onChange: vi.fn(), label: "Compte ligne 1" };
const tree = (extra = {}) => { hooks.cursor = 0; return AccountCombobox({ ...props, ...extra }); };
const input = (view) => view.props.children.find((child) => child?.type === "input");
const open = () => { input(tree()).props.onFocus({ target: { select() {} } }); return tree(); };

beforeEach(() => {
  hooks.values = [];
  props.onChange.mockClear();
  vi.stubGlobal("document", { body: {} });
});
afterEach(() => vi.unstubAllGlobals());

describe("account autocomplete presentation and keyboard behavior", () => {
  it("groups long names and their category without a translucent glass surface", () => {
    const html = renderToStaticMarkup(open());
    expect(html).toContain('class="entry-account-options"');
    expect(html).not.toContain('class="account-options glass"');
    expect(html).toContain('<strong class="mono">1111</strong><span class="account-option-details"><span class="account-option-name">Capital social</span><small class="muted">Financement permanent</small>');
    expect(html).toContain(comptes[1].libelleCompte);
    expect(html.match(/role="option"/g)).toHaveLength(2);
  });
  it("keeps arrow navigation, Enter selection and Escape dismissal", () => {
    open();
    const event = (key) => ({ key, preventDefault: vi.fn() });
    input(tree()).props.onKeyDown(event("ArrowDown"));
    expect(input(tree()).props["aria-activedescendant"]).toBe("account-test-1");
    input(tree()).props.onKeyDown(event("Enter"));
    expect(props.onChange).toHaveBeenCalledWith("2");
    expect(input(tree()).props["aria-expanded"]).toBe(false);
    open();
    input(tree()).props.onKeyDown(event("Escape"));
    expect(input(tree()).props["aria-expanded"]).toBe(false);
  });
  it("retains the full selected account identification and closes options when locked", () => {
    open();
    const html = renderToStaticMarkup(tree({ value: "2", disabled: true }));
    expect(html).toContain('title="3421 — ' + comptes[1].libelleCompte + '"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="listbox"');
  });
});

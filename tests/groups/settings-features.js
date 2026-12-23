// GROUP settings-features — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP settings-features — optional features (Settings > Features): Assistant,
   MCP server, IDE integration and theme editor are hidden and inactive until
   switched on. Covers the defaults, the switches and their persistence, the
   fallback for never-switched IDE/theme editor, unavailable features in the
   browser build and the gated IDE context-menu entries.
   Origin: 2026-12-22 (person-requested calmer Settings).
   ============================================================ */
group("settings-features");

const winStub = () => ({ isWindows: true, vsListInstances: () => Promise.resolve({ instances: [] }), vsOpenFile: () => Promise.resolve(), pathExists: () => Promise.resolve(true), openPath: () => Promise.resolve() });
const featurePill = (d, id) => d.querySelector('[data-feature-row="' + id + '"] .pill-toggle');
const featureOn = (d, id) => featurePill(d, id).getAttribute("aria-checked") === "true";
const shownInSettings = (d, w, id) => w.settingsShownWithin(d.getElementById(id), d.getElementById("settingsDialog").firstElementChild);
const THEME_IDS = ["settingsCustomThemesTitle", "customThemeListCard", "settingsCustomSyntaxTitle", "customSyntaxSchemeListCard"];

await withApp(async (w, d, T) => {
  section("settings-features a. Browser build: all optional features off, unavailable ones disabled with their need");
  w.openSettingsDialog();
  const nav = [...d.querySelectorAll("#settingsNav .settings-nav-item")].map(b => b.dataset.navTarget.replace("settingsSection", ""));
  assert(nav.join() === "Appearance,Behavior,Features,Ide,Llm,Formats,Folders,Shortcuts,License", "nav order, got " + nav.join());
  ["settingsNavItemIde", "settingsSectionIde", "settingsNavItemLlm", "settingsSectionLlm", ...THEME_IDS]
    .forEach(id => assert(!shownInSettings(d, w, id), "off by default: #" + id + " hidden"));
  ["assistant", "mcp", "ide"].forEach(id => {
    const row = d.querySelector('[data-feature-row="' + id + '"]');
    assert(featurePill(d, id).disabled && !featureOn(d, id), id + ": switch disabled and off");
    assert(/desktop app only/i.test(row.querySelector(".settings-row-hint").textContent), id + ": the hint says what it needs");
    assert(row.querySelector(".settings-feature-open").classList.contains("hidden"), id + ": no 'Settings' button while off");
  });
  assert(!featurePill(d, "themes").disabled && !featureOn(d, "themes"), "theme editor: available, off");
  fireClick(featurePill(d, "ide"), w);
  assert(!featureOn(d, "ide") && w.localStorage.getItem("philogg-feature-ide") === null, "a disabled switch stores nothing");
  w.innerWidth = 390;
  w.dispatchEvent(new w.Event("resize"));
  assert(featurePill(d, "themes").disabled && /wider window/.test(d.querySelector('[data-feature-row="themes"] .settings-row-hint').textContent), "phone: no theme editor, the switch is disabled and says why");
  w.innerWidth = 1440;
  w.dispatchEvent(new w.Event("resize"));
  assert(!featurePill(d, "themes").disabled, "...and comes back with a wider window");
});

const idb = new IDBFactory();
let stored = null;
await withApp(async (w, d, T) => {
  section("settings-features b. Switching the theme editor on shows its lists, stores, and 'Settings' jumps there");
  w.openSettingsDialog();
  fireClick(featurePill(d, "themes"), w);
  assert(featureOn(d, "themes") && w.localStorage.getItem("philogg-feature-themes") === "1", "stored on");
  THEME_IDS.forEach(id => assert(shownInSettings(d, w, id), "#" + id + " shown"));
  const jump = d.querySelector('[data-feature-row="themes"] .settings-feature-open');
  assert(!jump.classList.contains("hidden"), "'Settings' button appears");
  fireClick(jump, w);
  assert(d.querySelector(".settings-nav-item.active").dataset.navTarget === "settingsSectionAppearance", "it activates the section's nav item");
  fireClick(featurePill(d, "themes"), w);
  assert(w.localStorage.getItem("philogg-feature-themes") === "0" && !shownInSettings(d, w, "customThemeListCard"), "off again, stored");
  fireClick(featurePill(d, "themes"), w);
  stored = w.localStorage.getItem("philogg-feature-themes");
});

await withApp(async (w, d, T) => {
  section("settings-features c. Persisted switch survives a restart");
  w.openSettingsDialog();
  assert(featureOn(d, "themes") && shownInSettings(d, w, "customThemeListCard"), "still on after reload");
}, { beforeParse: win => win.localStorage.setItem("philogg-feature-themes", stored) });

await withApp(async (w, d, T) => {
  section("settings-features d. Never switched: a custom theme turns the theme editor on; an explicit off wins");
  w.openSettingsDialog();
  assert(featureOn(d, "themes") && shownInSettings(d, w, "customThemeListCard"), "existing custom theme: on");
  assert(w.localStorage.getItem("philogg-feature-themes") === null, "the derived state is not stored");
  fireClick(featurePill(d, "themes"), w);
  assert(!shownInSettings(d, w, "customThemeListCard"), "switched off: lists hidden");
  assert([...d.getElementById("settingsThemeDarkSelect").options].some(o => o.value === "custom-x"), "...but the custom theme stays selectable");
}, { beforeParse: win => win.localStorage.setItem("philogg-custom-themes", JSON.stringify([{ id: "custom-x", name: "Mine", scheme: "dark", colors: {} }])) });

await withApp(async (w, d, T) => {
  section("settings-features e. Windows: IDE off by default; on for a stored IDE setting; the context menu is gated");
  w.openSettingsDialog();
  assert(!featurePill(d, "ide").disabled && !featureOn(d, "ide") && !shownInSettings(d, w, "settingsSectionIde"), "off with nothing stored");
  fireClick(featurePill(d, "ide"), w);
  assert(shownInSettings(d, w, "settingsNavItemIde") && shownInSettings(d, w, "settingsSectionIde"), "on: section and nav item");
  const anchor = d.getElementById("settingsIdeAnchorFolder");
  anchor.value = "src";
  anchor.dispatchEvent(new w.Event("change", { bubbles: true }));
  const project = d.getElementById("settingsIdeRiderProject");
  project.value = "demo";
  project.dispatchEvent(new w.Event("change", { bubbles: true }));
  fireClick(d.getElementById("settingsIdeRiderEnabled"), w);
  w.closeSettingsDialog();
  const f = await w.addFile("a.log", makeLog(0, 3), () => {});
  T.state.activeId = f.id;
  w.render();
  f.entries[0].location = "C:\\src\\app\\Foo.cs line 12";
  const riderItem = d.getElementById("ctxOpenInRider");
  const openMenu = () => w.openContextMenu(new w.MouseEvent("contextmenu", { clientX: 10, clientY: 10 }), f.entries[0]);
  openMenu();
  assert(riderItem.style.display !== "none", "on: 'Open in Rider' offered");
  w.closeContextMenu();
  w.openSettingsDialog();
  fireClick(featurePill(d, "ide"), w);
  w.closeSettingsDialog();
  openMenu();
  assert(riderItem.style.display === "none", "feature off: no IDE entry");
  w.closeContextMenu();
  assert(w.localStorage.getItem("philogg-ide-rider-project") === "demo" && w.localStorage.getItem("philogg-ide-rider-enabled") === "1", "switching off keeps the entered values");
}, { philogg: winStub() });

await withApp(async (w, d, T) => {
  section("settings-features f. Windows, never switched, anchor folder stored: IDE on");
  w.openSettingsDialog();
  assert(featureOn(d, "ide") && shownInSettings(d, w, "settingsSectionIde"), "derived on");
}, { philogg: winStub(), beforeParse: win => win.localStorage.setItem("philogg-ide-anchor-folder", "Projects") });

await withApp(async (w, d, T) => {
  section("settings-features g. Desktop: Assistant and MCP share one section, each card follows its switch");
  w.openSettingsDialog();
  assert(!shownInSettings(d, w, "settingsSectionLlm"), "both off: no section");
  fireClick(featurePill(d, "mcp"), w);
  assert(shownInSettings(d, w, "settingsNavItemLlm") && shownInSettings(d, w, "settingsMcpCard") && !shownInSettings(d, w, "settingsLlmCard"), "MCP only");
  fireClick(featurePill(d, "assistant"), w);
  assert(shownInSettings(d, w, "settingsLlmCard") && w.localStorage.getItem("philogg-llm-enabled") === "1", "plus the assistant");
  fireClick(featurePill(d, "mcp"), w);
  assert(!shownInSettings(d, w, "settingsMcpCard") && shownInSettings(d, w, "settingsSectionLlm"), "assistant only");
}, { philogg: llmDesktopStub() });

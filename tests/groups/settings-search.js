// GROUP settings-search — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP settings-search — the search field in the Settings header: filters in
   place, lists matching settings of switched-off features with "Activate",
   dims nav items without hits, and takes Esc / Ctrl+F.
   Origin: 2026-12-22 (person-requested settings search).
   ============================================================ */
group("settings-search");

const search = (d, w, q) => { const i = d.getElementById("settingsSearch"); i.value = q; fireInput(i, w); };
const visibleIn = (d, w, el) => w.settingsShownWithin(el, d.getElementById("settingsDialog").firstElementChild);
const hitLabels = (d, w) => [...d.querySelectorAll("#settingsDialog .settings-section .settings-row")]
  .filter(r => visibleIn(d, w, r)).map(r => r.querySelector(".settings-row-label").textContent);
const inactive = (d, id) => d.querySelector('#settingsSearchInactive [data-inactive-feature="' + id + '"]');

await withApp(async (w, d, T) => {
  section("settings-search a. Filters in place; a found control works; terms are ANDed; keywords");
  w.openSettingsDialog();
  assert(d.activeElement === d.getElementById("settingsSearch"), "the field is focused on open");
  search(d, w, "start position");
  assert(hitLabels(d, w).join() === "Start position", "only the matching row, got " + hitLabels(d, w).join());
  assert(!visibleIn(d, w, d.getElementById("settingsSectionAppearance")), "sections without a hit are hidden");
  const title = [...d.querySelectorAll("#settingsSectionBehavior .settings-subsection-title")].filter(t => visibleIn(d, w, t));
  assert(title.length === 1 && title[0].textContent === "Views", "only the hit's group title stays");
  const end = [...d.querySelectorAll("#settingsSectionBehavior .assert-mode-btn")].find(b => visibleIn(d, w, b) && b.textContent === "End");
  fireClick(end, w);
  assert(d.getElementById("settingsOpenScrollPosition").value === "end", "the found control is the real one");
  search(d, w, "lines per step");
  assert(hitLabels(d, w).includes("Step unit"), "data-keywords find the parent setting");
  search(d, w, "accent color");
  assert(hitLabels(d, w).includes("Theme"), "accent color finds the theme rows");
  search(d, w, "");
  assert(!d.querySelector("#settingsDialog .settings-nomatch") && !d.querySelector(".settings-nav-nohit"), "empty field restores everything");
  search(d, w, "license");
  assert(visibleIn(d, w, d.getElementById("settingsSectionLicense")), "the License section is one item, found by its topic");
  search(d, w, "scheme");
  assert(!visibleIn(d, w, d.getElementById("settingsSectionLicense")), "words that only occur in the license prose do not show it");

  section("settings-search a2. Terms match at word starts; a section is found by the start of its title");
  search(d, w, "port");
  assert(!hitLabels(d, w).some(l => /Export|Decimal/.test(l)), "port does not find Export or supported, got " + hitLabels(d, w).join());
  assert(w.settingsMatches(["port"], "TCP Port") && !w.settingsMatches(["port"], "Export supported") && w.settingsMatches(["ctrl+f"], "Ctrl+F"), "word starts, special characters taken literally");
  search(d, w, "appearance");
  assert(hitLabels(d, w).includes("UI font") && hitLabels(d, w).includes("Theme"), "the section title lists its rows");

  section("settings-search b. No hits, nav dimming, Esc");
  search(d, w, "zzzz-nothing");
  const none = d.getElementById("settingsSearchEmpty");
  assert(visibleIn(d, w, none) && none.textContent === "No settings match \u201czzzz-nothing\u201d.", "says so, got " + none.textContent);
  search(d, w, "start position");
  const nav = t => d.querySelector('[data-nav-target="settingsSection' + t + '"]');
  assert(nav("Appearance").classList.contains("settings-nav-nohit") && !nav("Behavior").classList.contains("settings-nav-nohit"), "nav items without hits are dimmed");
  fireClick(nav("Appearance"), w);
  assert(d.getElementById("settingsSearch").value === "" && nav("Appearance").classList.contains("active"), "a dimmed item clears the search and jumps");
  search(d, w, "theme");
  fireKeydown(d, w, "Escape");
  assert(d.getElementById("settingsSearch").value === "" && !d.getElementById("settingsDialog").classList.contains("hidden"), "Esc clears the text first");
  fireKeydown(d, w, "Escape");
  assert(d.getElementById("settingsDialog").classList.contains("hidden"), "Esc on an empty field closes");

  section("settings-search c. Ctrl+F on Settings focuses the field, no find bar");
  const f = await w.addFile("a.log", makeLog(0, 3), () => {});
  T.state.activeId = f.id;
  w.render();
  w.openSettingsDialog();
  d.activeElement.blur();
  fireKeydown(d, w, "f", { ctrlKey: true });
  assert(d.activeElement === d.getElementById("settingsSearch") && d.getElementById("findBar").classList.contains("hidden"), "search focused");
  assert(d.getElementById("settingsSearch").value === "", "cleared on open");

  section("settings-search d. Re-rendered lists keep the filter");
  search(d, w, "bookmark");
  const before = [...d.querySelectorAll("#shortcutBindingsList .settings-row")].filter(r => visibleIn(d, w, r)).length;
  w.renderShortcutBindingsList();
  const after = [...d.querySelectorAll("#shortcutBindingsList .settings-row")].filter(r => visibleIn(d, w, r)).length;
  assert(before > 0 && after === before, "shortcut rows filtered again, " + before + " vs " + after);
});

await withApp(async (w, d, T) => {
  section("settings-search e. Inactive features: listed dimmed with Activate; unavailable ones without a button");
  w.openSettingsDialog();
  search(d, w, "scheme");
  const card = inactive(d, "themes");
  assert(card && card.querySelector(".settings-inactive-badge").textContent === "Off", "theme editor listed as Off");
  assert(card.querySelector(".settings-inactive-row") && !card.querySelector(".pill-toggle, select, input"), "label + hint rows, no controls");
  search(d, w, "server url");
  const assistant = inactive(d, "assistant");
  assert(assistant && assistant.querySelector(".settings-inactive-badge").textContent === "Desktop app only" && !assistant.querySelector("button"),
    "unavailable: the need instead of 'Off', no button");
  assert(!hitLabels(d, w).includes("Server URL"), "not among the normal hits");
  assert(!visibleIn(d, w, d.getElementById("settingsSearchEmpty")), "inactive hits count as hits");
  search(d, w, "scheme");
  fireClick(inactive(d, "themes").querySelector("button"), w);
  assert(w.localStorage.getItem("philogg-feature-themes") === "1", "Activate switches the feature on");
  assert(!inactive(d, "themes") && visibleIn(d, w, d.getElementById("customSyntaxSchemeListCard")), "the same search now shows them as normal rows");
  assert(d.activeElement === d.getElementById("settingsCustomThemesTitle") || d.activeElement === d.getElementById("settingsSectionAppearance"), "focus moves to what Activate revealed, got #" + d.activeElement.id);
  assert(d.querySelector(".settings-nav-item.active").dataset.navTarget === "settingsSectionAppearance", "and its nav item is active");

  section("settings-search e1. Unavailable features take one line, not their settings");
  search(d, w, "server url");
  assert(inactive(d, "assistant") && !inactive(d, "assistant").querySelector(".settings-inactive-row"), "name and need only");
  search(d, w, "mcp");
  assert(hitLabels(d, w).join() === "MCP server (external agents)", "mcp: only the Features row, got " + hitLabels(d, w).join());
  assert(!inactive(d, "mcp") && !inactive(d, "assistant"), "no second line for it, and no assistant rows from the shared section title");

  section("settings-search e2. 'Settings' of a feature works while a search hides its target");
  search(d, w, "theme editor");
  assert(!visibleIn(d, w, d.getElementById("settingsCustomThemesTitle")), "sanity: the target is no hit");
  fireClick(d.querySelector('[data-feature-row="themes"] .settings-feature-open'), w);
  assert(d.getElementById("settingsSearch").value === "" && visibleIn(d, w, d.getElementById("settingsCustomThemesTitle")), "the search is cleared and the target shown");
});

await withApp(async (w, d, T) => {
  section("settings-search f. Sections hidden on phone are not counted");
  w.innerWidth = 390;
  w.dispatchEvent(new w.Event("resize"));
  w.openSettingsDialog();
  assert(d.activeElement !== d.getElementById("settingsSearch"), "no auto focus on phone");
  search(d, w, "reset all");
  assert(!visibleIn(d, w, d.getElementById("settingsSectionShortcuts")), "Shortcuts stays hidden");
  search(d, w, "bookmark");
  assert(d.querySelector('[data-nav-target="settingsSectionShortcuts"]').classList.contains("settings-nav-nohit"), "and has no hit");
  search(d, w, "new scheme");
  assert(!inactive(d, "themes"), "no theme editor on phone, so not offered");
});

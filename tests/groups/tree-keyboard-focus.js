// GROUP tree-keyboard-focus — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP tree-keyboard-focus — the filter tree is one Tab stop
   Origin: 2026-12-22 (keyboard/screen-reader review). Row buttons are out of
   the Tab order, focusing the tree enters the tree region, Shift+F10 /
   ContextMenu opens a keyboard-operable row menu, and tree rows, level
   buttons and view tabs carry their state for screen readers.
   ============================================================ */
group("tree-keyboard-focus");

const tkfKey = (w, target, key, opts = {}) => {
  const ev = new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts });
  target.dispatchEvent(ev);
  return ev;
};

await withApp(async (w, d, T) => {
  section("tree-keyboard-focus a. one Tab stop, row buttons skipped, ARIA state");
  const f = await w.addFile("a.log", makeLog(0, 20), () => {});
  const a = w.createFilterNode(f.id, "text", "message");
  const b = w.createFilterNode(a.id, "text", "1");
  T.state.activeId = a.id;
  w.render();
  const tree = d.getElementById("sidebarScroll");
  assert(tree.getAttribute("role") === "tree" && tree.tabIndex === 0, "the tree container is the Tab stop");
  const buttons = [...d.querySelectorAll("#tree .tree-row button")];
  assert(buttons.length >= 6 && buttons.every(x => x.tabIndex === -1), "no row button is a Tab stop");
  const row = id => d.querySelector('#tree .tree-row[data-node-id="' + id + '"]');
  assert(row(a.id).getAttribute("role") === "treeitem" && row(a.id).getAttribute("aria-level") === "2" &&
    row(a.id).getAttribute("aria-selected") === "true" && row(a.id).getAttribute("aria-expanded") === "true", "active row ARIA");
  assert(row(b.id).getAttribute("aria-level") === "3" && row(b.id).getAttribute("aria-selected") === "false" && !row(b.id).hasAttribute("aria-expanded"), "leaf row ARIA");
  assert(tree.getAttribute("aria-activedescendant") === row(a.id).id, "active descendant points at the active row");

  T.state.focusRegion = "entries";
  tree.focus();
  assert(T.state.focusRegion === "tree", "focusing the tree enters the tree region");
  tkfKey(w, tree, "ArrowDown");
  assert(T.state.activeId === b.id, "arrows walk the tree");
  tkfKey(w, tree, "Enter");
  assert(T.state.focusRegion === "entries" && d.activeElement !== tree, "Enter goes to the log and drops the tree's focus");

  const lvl = d.querySelector("#levelBar .level-btn");
  assert(lvl.getAttribute("aria-pressed") === "false", "level button: not pressed");
  w.toggleLevelFilter(lvl.dataset.level);
  assert(d.querySelector("#levelBar .level-btn").getAttribute("aria-pressed") === "true", "level button: pressed");
  const tabs = [...d.querySelectorAll("#fhTabs .view-tab")];
  assert(tabs.filter(t => t.getAttribute("aria-pressed") === "true").length === 1 &&
    tabs.every(t => (t.getAttribute("aria-pressed") === "true") === t.classList.contains("active")), "view tabs carry aria-pressed");
});

await withApp(async (w, d, T) => {
  section("tree-keyboard-focus b. Shift+F10 / ContextMenu: keyboard menu with invert, colour and Esc");
  const f = await w.addFile("a.log", makeLog(0, 20), () => {});
  const a = w.createFilterNode(f.id, "text", "message");
  T.state.activeId = a.id;
  w.render();
  const tree = d.getElementById("sidebarScroll"), menu = d.getElementById("treeContextMenu");
  const items = () => [...menu.querySelectorAll(".ctx-item")];
  const go = action => {
    for (let i = 0; i < items().length && d.activeElement.dataset.action !== action; i++) tkfKey(w, d.activeElement, "ArrowDown");
    assert(d.activeElement.dataset.action === action, "arrowed to " + action);
    tkfKey(w, d.activeElement, "Enter");
  };
  tree.focus();
  const ev = tkfKey(w, tree, "F10", { shiftKey: true });
  assert(ev.defaultPrevented && !menu.classList.contains("hidden") && d.activeElement === items()[0], "menu open, first item focused");
  go("invert");
  assert(a.inverted === true && menu.classList.contains("hidden") && d.activeElement === tree, "inverted from the keyboard, focus back on the tree");

  tkfKey(w, tree, "ContextMenu");
  assert(!menu.classList.contains("hidden"), "ContextMenu key opens it too");
  tkfKey(w, d.activeElement, "Escape");
  assert(menu.classList.contains("hidden") && d.activeElement === tree && T.state.activeId === a.id, "Esc closes the menu only");

  tkfKey(w, tree, "ContextMenu");
  go("color");
  const picker = d.getElementById("colorPickerPopup");
  assert(!picker.classList.contains("hidden") && d.activeElement.classList.contains("cp-preset"), "colour picker open, a preset focused");
  assert(!tkfKey(w, d.activeElement, "Enter").defaultPrevented, "Enter is left to the focused preset");
  await new Promise(r => w.setTimeout(r, 0)); // the picker is registered (a person needs longer)
  fireClick(d.activeElement, w);
  assert(!!a.highlightColor, "colour set");
  await waitFor(() => d.activeElement === tree);
  assert(d.activeElement === tree, "focus back on the tree after picking");
});

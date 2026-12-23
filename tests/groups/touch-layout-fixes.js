// GROUP touch-layout-fixes — loaded by philogg.regression.test.js
// (tests/README.md → "Group files"): runs inside its main async function, so
// every harness helper (withApp, waitFor, assert, section, LOGSIM, ...) is in
// scope.

/* ============================================================
   GROUP touch-layout-fixes — findings of the phone / tablet usability tests
   Origin: 2026-12-22. jsdom has no layout: what is checked here are the
   behaviours (link pair tap, tap-through guard, card wrap estimate, hover
   label clamp) and the CSS rules as text; the geometry was proven in
   real Chromium.
   ============================================================ */
group("touch-layout-fixes");

const touchCss = fs.readFileSync(path.join(__dirname, "..", "philogg.html"), "utf8");
const setW = (w, px) => { w.innerWidth = px; w.dispatchEvent(new w.Event("resize")); };
const touchLog = LOGSIM.generateToStrings({ format: "default", entries: 800, seed: 7 })[0].text;

await withApp(async (w, d, T) => {
  section("touch-layout-fixes a. Card wrap: solid words keep word wrap, others wrap at any character");
  const msg = m => ({ id: "m", message: m });
  const wrap = (m, cols) => w.cardWrapForEntry(msg(m), cols);
  T.state.multilineMessages = false;
  assert(!wrap("Retrying operation, attempt 4 of 5", 10).anywhere, "plain words with punctuation: word wrap");
  assert(!wrap("Entering MoveTo()", 9).anywhere, "brackets at the ends of a word are solid");
  const r = wrap("channel=A bins=[0.06,0.73,0.44]", 20);
  assert(r.anywhere && r.lines === 2, "a word the browser may break moves down: counted per character (2 lines, not 3), got " + JSON.stringify(r));
  assert(!wrap("job J-1 ok", 20).anywhere, "a breakable word that fits on its line changes nothing");
  assert(w.cardWrapPartLines("abc " + "x-".repeat(8), 10, true) === 2, "anywhere: the long word fills the first line and runs on");
  assert(w.cardWrapPartLines("abc " + "x".repeat(16), 10) === 3, "word wrap: it moves to the next line first");
  assert(w.cardWrapPartLines("中".repeat(8), 10, true) === 2, "wide glyphs count two columns");
});

await withApp(async (w, d, T) => {
  section("touch-layout-fixes b. Rendered cards carry the class and the column width; a pair tap shows its entry");
  const f = await w.addFile("app.log", touchLog, () => {});
  T.state.activeId = f.id;
  w.render();
  setW(w, 390);
  Object.defineProperty(d.querySelector("#tableBody"), "clientWidth", { get: () => 200, configurable: true });
  w.render();
  const cols = w.eval("tableWrapCols");
  const rows = [...d.querySelectorAll("#tableRows .log-row")];
  const byId = new Map(T.currentViewEntries.map(x => [x.id, x]));
  assert(cols > 0 && rows.length > 0 && rows.every(row => {
    const m = row.querySelector(".col-msg");
    return m.classList.contains("card-anywhere") === w.cardWrapForEntry(byId.get(row.dataset.entryId), cols).anywhere &&
      m.style.maxWidth === (cols + 0.5) + "ch";
  }), "every card: card-anywhere and max-width follow the estimate");

  const moves = w.createFilterNode(f.id, "text", "Move requested", false, false, [], false, ["message"], false, false);
  const reached = w.createFilterNode(f.id, "text", "Position reached", false, false, [], false, ["message"], false, false);
  const link = w.createLinkNode(moves.id, reached.id, "after", 1, { key: { pattern: "job=[*]" } });
  T.state.activeId = link.id;
  w.render();
  const L = w.eval("linkPairsData");
  const sel = () => T.state.selectedId;
  const blocks = () => d.querySelectorAll("#linkBody .pair-block");
  const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  assert(blocks().length > 2 && w.linkRowHeight() === 52, "phone: pair rows are double height");

  w.selectEntry(L[0].realEntries[0].id, {});
  click(blocks()[1].querySelector(".pair-gutter"));
  assert(sel() === L[1].realEntries[0].id, "gutter tap selects the start entry");
  assert(w.eval("linkSelectedPairIndex") === 1 && blocks()[1].classList.contains("pair-selected"), "the pair stays selected");
  assert(w.eval("phoneSheetOpen") && d.querySelector("#detailPanel").textContent.includes(L[1].realEntries[0].message), "the sheet shows it");
  click(blocks()[1].querySelectorAll(".pair-row")[1]);
  assert(sel() === L[1].realEntries[1].id && w.eval("linkSelectedPairIndex") === 1, "tapping the end row shows the end entry, pair still selected");
  click(blocks()[2].querySelector(".pair-row"));
  assert(sel() === L[2].realEntries[0].id && w.eval("linkSelectedPairIndex") === 2, "another pair's start row");

  setW(w, 1440);
  w.render();
  assert(w.linkRowHeight() === 26, "desktop keeps the single-height rows");
  click(blocks()[0].querySelector(".pair-gutter"));
  assert(sel() === L[0].realEntries[0].id && d.querySelector("#detailMessage").textContent.includes(L[0].realEntries[0].message), "desktop: the detail panel follows too");
  click(blocks()[0].querySelector(".pair-gutter"));
  assert(w.eval("linkSelectedPairIndex") === null, "desktop: a second click still deselects");
});

await withApp(async (w, d, T) => {
  section("touch-layout-fixes c. A finger tap does not peek the collapsed detail panel; a mouse hover does");
  const f = await w.addFile("app.log", touchLog, () => {});
  T.state.activeId = f.id;
  w.render();
  const panel = d.querySelector("#detailPanel");
  w.toggleDetailCollapsed(true);
  const fire = (type, pointerType) => {
    const ev = new w.MouseEvent(type, { bubbles: false });
    if (pointerType) Object.defineProperty(ev, "pointerType", { value: pointerType });
    panel.dispatchEvent(ev);
  };
  fire("pointerenter", "touch"); fire("mouseenter");
  assert(!panel.classList.contains("peeking"), "touch: no peek");
  fire("pointerenter", "mouse"); fire("mouseenter");
  assert(panel.classList.contains("peeking"), "mouse: peek as before");
});

await withApp(async (w, d, T) => {
  section("touch-layout-fixes d. Level card clamp on pointerdown, strip fade classes, CSS rules");
  const f = await w.addFile("app.log", touchLog, () => {});
  T.state.activeId = f.id;
  w.render();
  const btn = d.querySelector("#levelBar .level-btn");
  const label = btn.querySelector(".row-action-label");
  Object.defineProperty(label, "offsetWidth", { value: 240 });
  btn.getBoundingClientRect = () => ({ left: 16, width: 44, right: 60 });
  label.style.position = "absolute";
  btn.dispatchEvent(new w.MouseEvent("pointerdown", { bubbles: true }));
  assert(label.style.getPropertyValue("--label-dx") === "90px", "centred at 38 with 240 wide: shifted 90px into view, got '" + label.style.getPropertyValue("--label-dx") + "'");

  const strip = d.createElement("div");
  Object.defineProperties(strip, { scrollWidth: { value: 500 }, clientWidth: { value: 200 } });
  strip.scrollLeft = 0; w.updateStripFade(strip);
  assert(strip.classList.contains("has-more-right") && !strip.classList.contains("has-more-left"), "start: fade on the right only");
  strip.scrollLeft = 300; w.updateStripFade(strip);
  assert(!strip.classList.contains("has-more-right") && strip.classList.contains("has-more-left"), "end: fade on the left only");

  const has = s => assert(touchCss.includes(s), "CSS rule: " + s);
  has("html{overflow:hidden;}");
  has("body.layout-phone #lowerTabs{order:0; flex:1 1 0;");
  has(".settings-row:has(> .settings-row-control > .pill-toggle):not(:has(select, input)){grid-template-columns:minmax(0, 1fr) auto;");
  has("body.layout-phone #formatList .filter-library-row, body.layout-phone #formatRuleList .filter-library-row{grid-template-columns:minmax(0, 1fr);}");
  has("body.layout-compact.level-labels-inline .level-btn, ");
  has("body.layout-compact .facet-value:not(.facet-link-colhead){min-height:36px;}");
  has("body.layout-compact #findCloseBtn, body.layout-compact #findBar .find-nav-btn{width:44px;");
  has("body.layout-compact .minimap-burst::after{");
  has("body.layout-compact .tree-row:hover .tree-mute,");
  has("body.layout-phone.sheet-open #linkToolbar{display:none;}");
});

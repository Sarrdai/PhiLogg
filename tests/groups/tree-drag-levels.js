// GROUP tree-drag-levels — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP tree-drag-levels — reorder, change level and move filters across
   files by dragging, with visual feedback
   Origin: 2026-12-22 (person-requested). A drag could only append a filter to
   the row it was dropped on: no reordering, a misleading "circular reference"
   toast on the own parent, and files listed under a ZIP/folder were no
   targets at all. The harness stubs every row box as 0..400px high, so
   clientY 10 / 200 / 390 = a row's top edge / middle / bottom edge.
   ============================================================ */
group("tree-drag-levels");
const tdSetup = (w, d, T) => {
  const scroll = d.querySelector("#sidebarScroll");
  const row = id => scroll.querySelector('.tree-row[data-node-id="' + id + '"]');
  const mouse = (el, type, x, y, buttons) => el.dispatchEvent(new w.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons, clientX: x, clientY: y }));
  const chip = d.querySelector("#treeDragChip"), line = d.querySelector("#treeDragLine");
  const hover = (from, toEl, y, dx = 0) => {
    mouse(row(from), "mousedown", 100, 200, 1);
    mouse(row(from), "mousemove", 110, 200, 1);
    mouse(toEl, "mousemove", 100 + dx, y, 1);
  };
  const drop = (toEl, y, dx = 0) => mouse(toEl, "mouseup", 100 + dx, y, 0);
  const drag = (from, to, y, dx) => { hover(from, row(to), y, dx); drop(row(to), y, dx); };
  return { scroll, row, mouse, chip, line, hover, drop, drag, kids: id => T.state.nodes[id].children.join() };
};

await withApp(async (w, d, T) => {
  const { row, chip, line, hover, drop, drag, kids } = tdSetup(w, d, T);
  const f = await w.addFile("a.log", makeLog(0, 12), () => {});
  const mk = (p, v) => w.createFilterNode(p, "text", v).id;
  const a = mk(f.id, "message"), b = mk(a, "entry"), c = mk(b, "e"), z = mk(f.id, "z");
  w.render();

  section("tree-drag-levels a. Reorder among siblings, undo and redo keep the position");
  hover(z, row(a), 10);
  assert(!line.classList.contains("hidden") && !line.classList.contains("same"), "the insertion line shows between two rows");
  assert(row(f.id).classList.contains("drag-parent"), "the new parent is highlighted");
  drop(row(a), 10);
  assert(kids(f.id) === [z, a].join(), "z was sorted before a");
  assert(line.classList.contains("hidden") && chip.classList.contains("hidden"), "line and chip are gone after the drop");
  w.undo();
  assert(kids(f.id) === [a, z].join(), "undo restores the order");
  w.redo();
  assert(kids(f.id) === [z, a].join(), "redo restores the dropped position, not the end");
  w.undo();

  section("tree-drag-levels b. Sideways picks the level at the end of a subtree");
  drag(c, c, 390, -18);
  assert(kids(a) === [b, c].join(), "one step left: one level up, right after its old parent");
  w.undo();
  drag(c, c, 390, -36);
  assert(kids(f.id) === [a, c, z].join(), "two steps left: two levels up, right after that ancestor");
  w.undo();
  hover(c, row(c), 390, 0);
  assert(line.classList.contains("same"), "no sideways move: the line is the neutral 'same place' one");
  const undoLen = T.undoStack.length;
  drop(row(c), 390, 0);
  assert(kids(b) === c && T.undoStack.length === undoLen, "...and dropping there changes nothing");

  section("tree-drag-levels c. Refused targets say why");
  hover(a, row(c), 200);
  assert(chip.classList.contains("blocked") && /Own child/.test(chip.textContent), "own child: refused with a reason");
  assert(row(c).classList.contains("drag-blocked") && row(a).classList.contains("drag-cause"), "target and cause are marked");
  drop(row(c), 200);
  assert(kids(f.id) === [a, z].join() && row(c).classList.contains("drag-refused"), "nothing moved, the target shakes");
  await waitFor(() => chip.classList.contains("hidden"));
  assert(!d.querySelector(".drag-refused"), "the refusal feedback clears itself");
  w.toggleBookmark(f.entries[2].id);
  w.render();
  const bm = f.children[0];
  hover(z, row(bm), 200);
  assert(/Auto-managed/.test(chip.textContent), "Bookmarks takes no dropped filter (it would be lost on restart)");
  drop(row(bm), 200);
  assert(T.state.nodes[z].parentId === f.id, "...and the filter stays");
  await waitFor(() => chip.classList.contains("hidden"));
  drag(z, bm, 10);
  assert(kids(f.id) === [bm, z, a].join(), "a drop above Bookmarks snaps below it");
  T.state.clipboard = { id: a, mode: "cut" };
  T.state.activeId = c;
  w.pasteClipboard();
  assert(/own child/.test(d.querySelector("#copyToast").textContent), "a refused paste names the same reason");
  T.state.activeId = f.id;
  w.pasteClipboard();
  assert(/already here/.test(d.querySelector("#copyToast").textContent), "pasting on the own parent no longer claims a circular reference");
  T.state.clipboard = null;

  section("tree-drag-levels d. Escape cancels");
  hover(z, row(a), 200);
  d.body.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  assert(!d.body.classList.contains("tree-dragging") && chip.classList.contains("hidden"), "drag is over");
  drop(row(a), 200);
  assert(T.state.nodes[z].parentId === f.id, "releasing the button afterwards moves nothing");

  section("tree-drag-levels e. Resting on a collapsed filter opens it");
  T.state.nodes[a].collapsed = true;
  w.render();
  d.elementFromPoint = () => row(a); // jsdom has none; the browser re-reads the row after a render
  hover(z, row(a), 200);
  await waitFor(() => !T.state.nodes[a].collapsed);
  assert(row(b) && row(a).classList.contains("drag-over"), "children are visible and the drag goes on across the render");
  drop(row(a), 200);
  assert(T.state.nodes[z].parentId === a, "z moved into it");
});

await withApp(async (w, d, T) => {
  const { row, chip, hover, drop, kids, scroll } = tdSetup(w, d, T);
  section("tree-drag-levels f. A target without matches is allowed, but announced");
  const f = await w.addFile("a.log", makeLog(0, 12), () => {});
  const g = await w.addFile("notes.txt", "first line\nsecond line\n", () => {}, "fmt-plaintext");
  assert(w.nodeIsPlainText(g.id), "sanity: the second file is plain text");
  const mk = (...r) => w.createFilterNode(f.id, ...r).id;
  const time = mk("timerange", { from: f.entries[1].ts, to: f.entries[5].ts });
  const level = mk("level", ["INFO"]);
  const col = mk("text", "main", false, null, false, ["thread"]);
  const text = mk("text", "message");
  const sel = w.createSelectionFilterNode(f.id, [f.entries[0].id, f.entries[1].id]).id;
  w.render();
  for (const [id, why] of [[time, "No timestamps"], [level, "No levels"], [col, "No such column"], [sel, "Bound to its file"], [text, ""]]) {
    hover(id, row(g.id), 200);
    assert(chip.classList.contains("warn") && chip.textContent.includes("0 matches" + (why ? " · " + why : "")), "warns: 0 matches " + why);
    drop(row(g.id), 200);
    assert(T.state.nodes[id].parentId === g.id, "...and still moves");
    assert(row(id).querySelector(".tree-count").classList.contains("zero"), "its 0 is shown as a pill in the tree");
    w.undo();
    assert(!row(id).querySelector(".tree-count").classList.contains("zero"), "back in its own file the pill is gone");
  }
  const inv = w.createFilterNode(f.id, "timerange", { from: f.entries[1].ts, to: f.entries[5].ts }, true).id;
  w.render();
  hover(inv, row(g.id), 200);
  assert(!chip.classList.contains("warn"), "an inverted time filter matches every line there: no warning");
  w.endTreeDrag();

  section("tree-drag-levels g. Files listed under a ZIP are targets, unopened ones say so");
  g.zipId = "zip-td";
  T.state.zips.push({ id: "zip-td", name: "x.zip", entries: [{ name: "notes.txt" }, { name: "closed.log" }], inlineViewers: new Map() });
  w.render();
  assert(!d.querySelector('#tree .tree-row[data-node-id="' + g.id + '"]') && row(g.id), "sanity: the file sits in the ZIP section, outside #tree");
  const closed = [...scroll.querySelectorAll(".folder-watch-file")].find(r => /closed\.log/.test(r.textContent));
  hover(text, closed, 200);
  assert(chip.classList.contains("blocked") && /Not opened/.test(chip.textContent), "an unopened file is refused with a reason");
  drop(closed, 200);
  hover(text, row(g.id), 200);
  drop(row(g.id), 200);
  assert(kids(g.id) === text, "the opened one takes the filter");
  w.undo();

  section("tree-drag-levels h. Touch: hold, then drag; an early move scrolls");
  const touch = (el, type, x, y) => {
    const ev = new w.Event(type, { bubbles: true, cancelable: true });
    ev.touches = type === "touchend" ? [] : [{ clientX: x, clientY: y }];
    el.dispatchEvent(ev);
    return ev;
  };
  let under = null;
  d.elementFromPoint = () => under;
  const src = row(text);
  touch(src, "touchstart", 100, 200);
  assert(!touch(src, "touchmove", 100, 240).defaultPrevented, "moving right away is left to the browser (scroll)");
  touch(src, "touchend");
  await new Promise(r => setTimeout(r, 550)); // longer than the hold: the early move must have disarmed it
  under = row(level);
  assert(!touch(src, "touchmove", 100, 260).defaultPrevented && !d.body.classList.contains("tree-dragging"), "...and never becomes a drag");
  touch(src, "touchstart", 100, 200);
  await waitFor(() => T.treeDrag);
  assert(touch(src, "touchmove", 100, 230).defaultPrevented && d.body.classList.contains("tree-dragging"), "after the hold the move drags");
  assert(touch(src, "touchend").defaultPrevented, "no click follows the drop");
  assert(T.state.nodes[text].parentId === level, "dropped into the filter under the finger");
});

await withApp(async (w, d, T) => {
  const { row, chip, line, hover, drag, kids } = tdSetup(w, d, T);
  const f = await w.addFile("a.log", makeLog(0, 12), () => {});
  const a = w.createFilterNode(f.id, "text", "message").id, b = w.createFilterNode(a, "text", "entry").id;
  const z = w.createFilterNode(f.id, "text", "z").id;
  w.render();
  const px = (el, side) => parseFloat(el.style[side]);

  section("tree-drag-levels i. UI scale: line and chip stay at the pointer, one level stays one indent step");
  hover(z, row(a), 10);
  const at100 = { left: px(line, "left"), top: px(line, "top"), chip: px(chip, "left") };
  w.endTreeDrag();
  w.applyFontScale(150);
  hover(z, row(a), 10);
  const rowLeft = row(a).getBoundingClientRect().left;
  assert(Math.abs(px(line, "top") - at100.top / 1.5) < 0.01, "line top in layout px, got " + line.style.top);
  assert(Math.abs(px(line, "left") - (at100.left - rowLeft + rowLeft / 1.5)) < 0.01, "the indent is not divided, got " + line.style.left);
  assert(Math.abs(px(chip, "left") - ((at100.chip - 14) / 1.5 + 14)) < 0.01, "chip beside the pointer, got " + chip.style.left);
  w.endTreeDrag();
  drag(b, b, 390, -27);
  assert(kids(f.id) === [a, b, z].join(), "27 visual px = one level at 150%");
  w.undo();
  w.applyFontScale(100);

  section("tree-drag-levels j. A file drawn deeper (ZIP/folder subfolder) shifts the line with its rows");
  [f.id, a, b, z].forEach(id => { row(id).style.paddingLeft = (parseFloat(row(id).style.paddingLeft) + 36) + "px"; });
  hover(z, row(a), 10);
  assert(px(line, "left") === at100.left + 36, "two levels further right, got " + line.style.left);
  w.endTreeDrag();

  section("tree-drag-levels k. A move that changes nothing writes no row class");
  hover(z, row(a), 200);
  let writes = 0;
  const seen = new w.MutationObserver(list => { writes += list.length; });
  seen.observe(d.querySelector("#sidebarScroll"), { subtree: true, attributes: true, attributeFilter: ["class"] });
  w.updateTreeDrag();
  writes += seen.takeRecords().length;
  seen.disconnect();
  assert(writes === 0 && row(a).classList.contains("drag-over") && row(z).classList.contains("dragging"), "marks kept, " + writes + " writes");
  w.endTreeDrag();
  assert(!d.querySelector(".drag-over, .dragging"), "and all gone at the end");

  section("tree-drag-levels l. A watched-for filter (alert) with 0 matches is no warning");
  const count = () => row(z).querySelector(".tree-count");
  assert(count().classList.contains("zero"), "sanity: amber without an alert");
  T.state.nodes[z].alert = true;
  w.render();
  assert(count().textContent === "0" && !count().classList.contains("zero"), "plain 0 with an alert");
});

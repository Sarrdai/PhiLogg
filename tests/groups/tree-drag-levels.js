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
    if (!why) {
      assert(!chip.classList.contains("warn"), "a plain text filter is only evaluated after a short rest");
      await waitFor(() => chip.classList.contains("warn"));
    }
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
  await waitFor(() => chip.querySelector(".tdc-count"));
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

await withApp(async (w, d, T) => {
  const { row, chip, line, hover, drop, drag, kids } = tdSetup(w, d, T);
  const f = await w.addFile("a.log", makeLog(0, 12), () => {});
  const mk = (p, v) => w.createFilterNode(p, "text", v).id;
  const a = mk(f.id, "message"), b = mk(a, "entry"), z = mk(f.id, "zzz"), q = mk(f.id, "INFO"), e = mk(f.id, "e");
  const select = (active, ...ids) => { T.state.activeId = active; T.state.multiSelect = new Set(ids); w.render(); };
  const start = [a, z, q, e].join();

  section("tree-drag-levels m. Dragging a selected filter moves the whole selection");
  select(e, z, e);
  hover(e, row(a), 10);
  assert(chip.querySelector(".tdc-name").textContent === "2 filters", "the chip counts them, got " + chip.textContent);
  assert(row(z).classList.contains("dragging") && row(e).classList.contains("dragging"), "both rows are faded");
  drop(row(a), 10);
  assert(kids(f.id) === [z, e, a, q].join(), "both moved, in tree order");
  w.undo();
  assert(kids(f.id) === start, "one undo step puts both back");
  w.redo();
  assert(kids(f.id) === [z, e, a, q].join(), "redo moves both again");
  w.undo();
  select(z, z, e);
  drag(q, a, 10);
  assert(kids(f.id) === [q, a, z, e].join(), "a filter outside the selection moves alone");
  w.undo();
  select(a, a, b, q);
  drag(b, z, 390);
  assert(kids(f.id) === [z, a, q, e].join() && kids(a) === b, "a selected child stays attached to its selected parent");
  w.undo();
  select(a, a, z);
  hover(z, row(b), 200);
  assert(chip.classList.contains("blocked") && /Own child/.test(chip.textContent), "refused when one of them can't go there");
  w.endTreeDrag();
  select(z, z, q);
  hover(q, row(z), 390);
  assert(line.classList.contains("same"), "the gap between two selected neighbors changes nothing");
  w.endTreeDrag();
  hover(q, row(a), 200);
  await waitFor(() => chip.classList.contains("warn"));
  assert(/1 with 0 matches/.test(chip.textContent) && row(z).classList.contains("drag-cause") && !row(q).classList.contains("drag-cause"), "says how many match nothing and marks them, got " + chip.textContent);
  drop(row(a), 200);
  assert(kids(a) === [b, z, q].join() && T.state.activeId === q && T.state.multiSelect.size === 2, "moved; the selection stays");
  w.undo();

  section("tree-drag-levels n. The chip counts the matches below the new parent after a short rest");
  select(a);
  let runs = 0;
  const real = w.evaluateFilterCondition;
  w.evaluateFilterCondition = (...args) => { runs++; return real(...args); };
  hover(q, row(a), 200);
  assert(runs === 0 && !chip.querySelector(".tdc-count"), "nothing is evaluated while the pointer passes by");
  await waitFor(() => chip.querySelector(".tdc-count"));
  const expected = real(T.state.nodes[q], w.getEntries(a), f.id).length;
  const word = expected === 1 ? " match" : " matches";
  assert(chip.querySelector(".tdc-count").textContent === expected + word, "got " + chip.textContent);
  const before = runs;
  w.updateTreeDrag();
  assert(runs === before && chip.querySelector(".tdc-count"), "known counts are not evaluated again");
  w.endTreeDrag();
  hover(q, row(a), 200);
  w.endTreeDrag();
  await new Promise(res => setTimeout(res, 150));
  assert(runs === before, "a drag that ended early evaluates nothing");
  w.evaluateFilterCondition = real;

  section("tree-drag-levels o. A new order keeps the active filter, a new parent activates the moved one");
  select(a);
  drag(e, z, 10);
  assert(kids(f.id) === [a, e, z, q].join() && T.state.activeId === a, "sorted, a stays active");
  w.undo();
  assert(kids(f.id) === start && T.state.activeId === a, "undo keeps it too");
  w.redo();
  assert(T.state.activeId === a, "and redo");
  w.undo();
  drag(e, a, 200);
  assert(T.state.nodes[e].parentId === a && T.state.activeId === e, "a new parent activates the moved filter");
  w.undo();

  section("tree-drag-levels p. Ctrl+Shift+arrows move filters from the keyboard");
  const key = k => d.body.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Arrow" + k, ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
  T.state.focusRegion = "tree";
  select(q);
  key("Up");
  assert(kids(f.id) === [a, q, z, e].join() && T.state.activeId === q, "up");
  key("Down"); key("Down");
  assert(kids(f.id) === [a, z, e, q].join(), "down twice");
  const steps = T.undoStack.length;
  key("Down");
  assert(kids(f.id) === [a, z, e, q].join() && T.undoStack.length === steps, "the last one stays, without an undo step");
  key("Up"); key("Up"); key("Right");
  assert(kids(a) === [b, q].join(), "right: into the filter above, as its last child");
  key("Left");
  assert(kids(f.id) === start.replace([z, q].join(), [q, z].join()) && kids(a) === b, "left: out again, right behind the old parent");
  key("Left");
  assert(T.state.nodes[q].parentId === f.id, "left at the top level does nothing");
  key("Down");
  select(z, z, q);
  key("Up");
  assert(kids(f.id) === [z, q, a, e].join(), "a selection moves as a block");
  w.undo();
  assert(kids(f.id) === start, "in one undo step");
  select(b, b, q);
  key("Up");
  assert(kids(f.id) === start && /same level/.test(d.querySelector("#copyToast").textContent), "filters on different levels are refused with a hint");
  w.toggleBookmark(f.entries[2].id);
  const bm = f.children[0];
  select(a);
  key("Up"); key("Right");
  assert(f.children[0] === bm && f.children[1] === a, "nothing goes above or into Bookmarks");
  T.state.focusRegion = "entries";
  select(q);
  key("Up");
  assert(f.children.slice(1).join() === start, "only while the tree has the focus");
});

// GROUP unfold-surroundings — loaded by philogg.regression.test.js
// (tests/README.md → "Group files"): runs inside its main async function, so
// every harness helper (withApp, waitFor, assert, section, fs, path, LOGSIM,
// ...) is in scope.

/* ============================================================
   GROUP unfold-surroundings — the Filtered view unfolds the log lines around
   a row in place (double-click / Enter / row menu / toolbar), with "Show
   more" and "… N lines" fillers next to the unfolded rows only.
   ============================================================ */
group("unfold-surroundings");
{
  const [unfoldFile] = LOGSIM.generateToStrings({ format: "default", entries: 1000, seed: 5 });
  const setup = async (w, T, query) => {
    const f = await w.addFile(unfoldFile.name, unfoldFile.text, () => {});
    const node = w.createFilterNode(f.id, "text", query || "Benutzer");
    T.state.activeId = node.id;
    w.render();
    return { f, node };
  };
  const ids = T => T.currentViewEntries.map(e => e.id);
  const rowOf = (d, id) => d.querySelector('#tableRows .log-row[data-entry-id="' + id + '"]');
  const fillers = d => [...d.querySelectorAll("#tableRows .ctx-gap-placeholder")];
  const idxOf = (f, id) => f.entries.findIndex(e => e.id === id);
  // A match with more than two steps of hidden lines on both sides.
  const isolated = (f, T) => T.currentViewEntries.findIndex((e, i, all) => i > 0 && i < all.length - 1 &&
    idxOf(f, e.id) - idxOf(f, all[i - 1].id) > 45 && idxOf(f, all[i + 1].id) - idxOf(f, e.id) > 45);
  // jsdom has no layout: what the list is tall, by the rows' and fillers' own heights.
  const renderedHeight = d => [...d.querySelector("#tableRows").children].reduce((n, el) => n + parseFloat(el.style.height), 0);
  // The same span taken from the offsets array (the rendered window only).
  const offsetSpan = (w, T) => {
    const o = w.buildRowOffsets(T.currentViewEntries), win = T.tableRowsWindow;
    return o[win.end] - (win.start ? o[win.start] : 0);
  };

  await withApp(async (w, d, T) => {
    section("unfold-surroundings: toggle, fillers, toolbar");
    const { f, node } = await setup(w, T);
    const base = ids(T);
    assert(base.length > 3, "the sample has a few matches (" + base.length + ")");
    assert(!fillers(d).length && !d.querySelector("#tableRows .unfold-dot"), "nothing unfolded: no fillers, no marks, the view looks as before");
    assert(w.needsRowOffsets() === false, "nothing unfolded: the flat fast path (no row offsets)");

    const k = isolated(f, T);
    assert(k > 0, "an isolated match exists");
    const id = base[k], at = idxOf(f, id);
    const statsBefore = JSON.stringify([w.getEntries(node.id).length, node.children.length, d.querySelector("#levelBar").textContent]);
    // A real click pair first, then the dblclick on the same element.
    const row = rowOf(d, id);
    fireClick(row, w);
    fireClick(row, w);
    assert(rowOf(d, id) === row, "the clicks keep the row element, so the browser pairs them into a dblclick");
    fireDblClick(row, w);
    assert(T.fhActiveTab === "filter", "double-click stays in Filtered");
    assert(T.currentViewEntries.length === base.length + 20, "one step (10 lines) either side is unfolded");
    assert(ids(T).slice(k, k + 21).join() === f.entries.slice(at - 10, at + 11).map(e => e.id).join(), "the lines around the row, in file order");
    assert(T.state.selectedId === id, "the selection is unchanged");
    assert(rowOf(d, id).querySelector(".unfold-dot") && !rowOf(d, id).classList.contains("unfold-row"), "the match carries the dot");
    const near = f.entries[at - 1].id;
    assert(rowOf(d, near).classList.contains("unfold-row") && rowOf(d, near).querySelector(".unfold-band"), "an unfolded row carries the band");
    assert(!rowOf(d, near).querySelector(".unfold-dot"), "...and no dot");
    assert(JSON.stringify([w.getEntries(node.id).length, node.children.length, d.querySelector("#levelBar").textContent]) === statsBefore,
      "counts, children and the level bar are unaffected");
    w.applyFhView("table");
    w.applyFhView("filter");
    w.render();
    assert(T.currentViewEntries.length === base.length + 20, "the unfolding survives a tab round trip");

    // Fillers: only next to the unfolded block — step + "… N lines" on both sides.
    const fl = fillers(d);
    assert(fl.length === 4, "two fillers above and two below the block (" + fl.length + ")");
    assert(fl.filter(x => x.textContent.includes("Show more (+10)")).length === 2, "a 'Show more (+10)' step on each side");
    assert(fl.filter(x => / lines?$/.test(x.textContent.trim())).length === 2, "and the '… N lines' stand-ins");
    assert(w.needsRowOffsets(), "fillers switch the variable-height path on");
    assert(offsetSpan(w, T) === renderedHeight(d), "the row offsets equal the sum of row and filler heights");

    // "Show more" grows the block it sits against.
    fireClick(fl.find(x => x.textContent.includes("Show more")), w);
    assert(T.currentViewEntries.length === base.length + 30, "Show more reveals one more step");
    assert(ids(T).includes(f.entries[at - 20].id), "...above the block");
    const all = fillers(d).find(x => / lines?$/.test(x.textContent.trim()));
    const n = parseInt(all.textContent.replace(/\D/g, ""), 10);
    fireClick(all, w);
    assert(T.currentViewEntries.length === base.length + 30 + n, "'… N lines' reveals that whole stretch");

    // The band collapses its whole run.
    fireClick(rowOf(d, f.entries[at + 1].id).querySelector(".unfold-band"), w);
    assert(!ids(T).includes(f.entries[at + 1].id) && !ids(T).includes(f.entries[at + 10].id), "the band collapses its run");
    assert(ids(T).includes(f.entries[at - 1].id), "the other block stays open");

    // Toggle again: the window holds hidden lines below, so it reveals first; then hides.
    fireDblClick(rowOf(d, id), w);
    assert(ids(T).includes(f.entries[at + 1].id), "a toggle with something hidden in the window reveals it");
    fireDblClick(rowOf(d, id), w);
    assert(ids(T).join() === base.join() && !fillers(d).length, "a toggle with nothing hidden closes: back to the plain result");
    assert(w.needsRowOffsets() === false && !d.querySelector("#tableRows .unfold-dot"), "...and the flat path, unmarked");

    section("unfold-surroundings: toggle on a revealed row, selection, keys");
    w.selectEntry(id);
    fireKeydown(d, w, "Enter");
    assert(ids(T).includes(f.entries[at + 10].id), "Enter toggles the surroundings of the selected row");
    w.selectEntry(f.entries[at + 9].id);
    fireKeydown(d, w, "Enter");
    assert(ids(T).includes(f.entries[at + 19].id), "it works on an unfolded row too");
    assert(T.state.selectedId === f.entries[at + 9].id, "selection unchanged");
    w.selectEntry(id);
    fireKeydown(d, w, "ArrowDown", { ctrlKey: true });
    assert(T.state.selectedId === base[k + 1], "Ctrl+Down skips the unfolded lines to the next match");
    fireKeydown(d, w, "ArrowUp", { ctrlKey: true });
    assert(T.state.selectedId === id, "Ctrl+Up goes back");
    w.selectEntry(f.entries[at + 2].id);
    fireKeydown(d, w, "Enter"); // nothing hidden around it: closes, itself included
    assert(!ids(T).includes(f.entries[at + 2].id) && T.state.selectedId === f.entries[at + 2].id, "collapsing keeps the selection");
    fireKeydown(d, w, "ArrowDown");
    assert(idxOf(f, T.state.selectedId) > at + 2, "the arrows continue from where the collapsed row was");

    section("unfold-surroundings: toolbar buttons");
    const around = d.querySelector("#unfoldAround"), expand = d.querySelector("#unfoldAll"), collapse = d.querySelector("#unfoldCollapse");
    // After "Expand all" a toggle closes the block(s) at that row only.
    w.setAllUnfolded(true);
    w.toggleSurroundings(id);
    assert(!ids(T).includes(f.entries[at - 1].id) && !ids(T).includes(f.entries[at + 1].id), "Expand all, then a toggle: the lines beside that match are hidden");
    assert(ids(T).includes(f.entries[idxOf(f, base[k + 1]) + 1].id) && ids(T).includes(f.entries[idxOf(f, base[k - 1]) - 1].id), "...the blocks beyond the neighbouring matches stay open");
    w.setAllUnfolded(false);
    assert(!around.disabled && !expand.disabled && collapse.disabled, "collapsed: only expanding is offered");
    fireClick(around, w);
    assert(base.every(bid => ids(T).includes(bid)) && T.currentViewEntries.length > base.length, "expand around matches");
    assert(ids(T).includes(f.entries[idxOf(f, base[0]) + 10].id), "...one step around every match");
    fireClick(expand, w);
    assert(ids(T).join() === f.entries.map(e => e.id).join(), "expand all shows the whole log");
    assert(!fillers(d).length && expand.disabled, "nothing left hidden");
    fireClick(collapse, w);
    assert(ids(T).join() === base.join(), "collapse all");
    assert(w.getEntries(node.id).length === base.length, "the result itself never changed");

    section("unfold-surroundings: row menu");
    fireContextMenu(rowOf(d, id), w);
    const item = d.querySelector("#ctxSurround");
    assert(item.style.display !== "none" && item.textContent.includes("Show surroundings"), "the row menu offers 'Show surroundings'");
    fireClick(item, w);
    assert(T.currentViewEntries.length === base.length + 20, "...and unfolds");
    fireContextMenu(rowOf(d, id), w);
    assert(d.querySelector("#ctxSurround").textContent.includes("Hide surroundings"), "then 'Hide surroundings'");
    fireClick(d.querySelector("#ctxSurround"), w);
    assert(T.currentViewEntries.length === base.length, "...which closes");

    section("unfold-surroundings: tail append keeps, node switch drops");
    fireDblClick(rowOf(d, id), w);
    const unfolded = ids(T).join();
    const last = f.entries[f.entries.length - 1];
    f.entries.push(Object.assign({}, last, { id: last.id + "-tail", ts: last.ts + 1 }));
    w.invalidateAllCaches();
    w.render();
    assert(ids(T).join() === unfolded, "an appended entry keeps the unfolded ranges");
    T.state.activeId = f.id;
    w.render();
    assert(around.disabled && expand.disabled && /no hidden lines/.test(around.dataset.disabledReason || ""), "a file node with nothing hidden: disabled, with a reason");
    T.state.activeId = node.id;
    w.render();
    assert(ids(T).join() === base.join(), "switching the node drops the ranges");

    section("unfold-surroundings: level filter, column sort");
    fireDblClick(rowOf(d, id), w);
    T.state.levelFilter.add("INFO");
    w.render();
    assert(T.currentViewEntries.length === base.length + 20, "the lines a level filter hides stay reachable by unfolding");
    T.state.levelFilter.clear();
    T.state.activeId = f.id;
    T.state.levelFilter.add("ERROR");
    w.render();
    const errors = T.currentViewEntries.length;
    fireDblClick(rowOf(d, T.currentViewEntries[1].id), w);
    assert(T.currentViewEntries.length > errors, "on a file node with a level filter, the hidden levels unfold");
    T.state.levelFilter.clear();
    T.state.activeId = node.id;
    w.render();
    T.state.sortColumn = "level";
    w.render();
    fireDblClick(rowOf(d, id), w);
    assert(T.currentViewEntries.length === base.length && T.fhActiveTab === "filter", "column sort: double-click does nothing");
    assert(around.disabled && /sort/.test(around.dataset.disabledReason), "...the buttons say why");
    fireContextMenu(rowOf(d, id), w);
    assert(d.querySelector("#ctxSurround").classList.contains("disabled") && /sort/.test(d.querySelector("#ctxSurround").title), "...so does the menu item");
    w.closeContextMenu();
    T.state.sortColumn = null;
    w.render();
  });

  await withApp(async (w, d, T) => {
    section("unfold-surroundings: repeats, temp anchor, notes and multiline");
    const { f, node } = await setup(w, T);
    const base = ids(T);
    // Repeats: a run of two identical rows, folded; a revealed line inside its span opens it.
    const k = isolated(f, T);
    const at = idxOf(f, base[k]);
    const first = f.entries[at];
    const twin = f.entries[at + 3];
    Object.assign(twin, { level: first.level, thread: first.thread, location: first.location, method: first.method, message: first.message, raw: first.raw });
    w.invalidateAllCaches();
    w.setRepeatCollapse(true);
    assert(rowOf(d, first.id).querySelector(".repeat-badge") && !ids(T).includes(twin.id), "a folded run");
    fireDblClick(rowOf(d, first.id), w);
    assert(ids(T).includes(twin.id) && ids(T).includes(f.entries[at + 1].id), "its surroundings unfold the run");
    assert(ids(T).indexOf(twin.id) === ids(T).indexOf(first.id) + 3, "...members and unfolded lines in file order");
    w.setAllUnfolded(false);
    assert(!ids(T).includes(twin.id), "collapsed: the run folds again");
    w.setRepeatCollapse(false);

    // Notes + multiline: the offsets still add up.
    w.setNoteAndRepaint(base[k], "look here");
    T.state.multilineMessages = true;
    w.render();
    fireDblClick(rowOf(d, base[k]), w);
    assert(d.querySelector("#tableRows .note-row"), "the note row is there");
    assert(offsetSpan(w, T) === renderedHeight(d), "notes + multiline: offsets = rows + notes + fillers");
    w.setAllUnfolded(false);
    T.state.multilineMessages = false;
    w.render();

    // Temp anchor: a selection outside the filter stays a ghost row, unmarked.
    T.state.activeId = f.id;
    w.render();
    const outsider = f.entries[at + 30];
    w.selectEntry(outsider.id);
    w.applyTempAnchorOnActiveNodeSwitch(node.id);
    T.state.activeId = node.id;
    w.render();
    assert(d.querySelector("#tableRows .temp-anchor-row"), "a temp anchor row");
    fireDblClick(rowOf(d, base[k]), w);
    const ghost = d.querySelector("#tableRows .temp-anchor-row");
    assert(ghost && !ghost.querySelector(".unfold-dot") && !ghost.querySelector(".unfold-band"), "the ghost row is neither match nor unfolded line");
    assert(ids(T).filter(x => x === outsider.id).length === 1, "and is not listed twice");
    w.setAllUnfolded(true);
    assert(ids(T).filter(x => x === outsider.id).length === 1, "also with everything expanded");
    w.selectEntry(base[k]); // drops the anchor: its line is an ordinary unfolded one now
    assert(!d.querySelector("#tableRows .temp-anchor-row") && ids(T).includes(outsider.id), "a dropped anchor stays as an unfolded line");
  });
}

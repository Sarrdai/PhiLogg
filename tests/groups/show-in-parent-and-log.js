// GROUP show-in-parent-and-log — loaded by philogg.regression.test.js
// (tests/README.md → "Group files"): runs inside its main async function, so
// every harness helper (withApp, waitFor, assert, section, fs, path, LOGSIM,
// ...) is in scope.

/* ============================================================
   GROUP show-in-parent-and-log — the two jumps out of a filtered view
   (Shift+Enter / Ctrl+Enter / row menu), the Link view's double-click, the
   plain-text root's double-click.
   ============================================================ */
group("show-in-parent-and-log");
{
  const [jumpFile] = LOGSIM.generateToStrings({ format: "default", entries: 400, seed: 5 });
  const ids = T => T.currentViewEntries.map(e => e.id);
  const rowOf = (d, id) => d.querySelector('#tableRows .log-row[data-entry-id="' + id + '"]');

  await withApp(async (w, d, T) => {
    section("show-in-parent-and-log: parent filter, full log, Back");
    const f = await w.addFile(jumpFile.name, jumpFile.text, () => {});
    const parent = w.createFilterNode(f.id, "text", "e"); // nearly everything
    const child = w.createFilterNode(parent.id, "text", "Slow query");
    T.state.activeId = child.id;
    w.render();
    const base = ids(T);
    const id = base[2];

    w.selectEntry(id);
    fireKeydown(d, w, "Enter", { shiftKey: true });
    assert(T.state.activeId === parent.id && T.state.selectedId === id, "Shift+Enter: the parent filter, same entry selected");
    assert(rowOf(d, id).classList.contains("selected"), "...and on screen");
    w.navigateBack();
    assert(T.state.activeId === child.id && T.state.selectedId === id, "Back returns");
    fireKeydown(d, w, "Enter", { ctrlKey: true });
    assert(T.state.activeId === f.id && T.state.selectedId === id, "Ctrl+Enter: the full log");
    assert(ids(T).length === f.entries.length, "the root's whole list");
    const before = ids(T).join();
    fireKeydown(d, w, "Enter", { ctrlKey: true });
    fireKeydown(d, w, "Enter", { shiftKey: true });
    assert(T.state.activeId === f.id && ids(T).join() === before, "on a file node both jumps do nothing");

    section("show-in-parent-and-log: an unfolded line, level filter");
    T.state.activeId = child.id;
    w.render();
    fireDblClick(rowOf(d, id), w);
    const at = f.entries.findIndex(e => e.id === id);
    // A line around the match that the parent filter does not hold either.
    const outside = f.entries.slice(at + 1).find(e => !/slow/i.test(e.message));
    const parent2 = w.createFilterNode(f.id, "text", "Slow query");
    const child2 = w.createFilterNode(parent2.id, "text", "Slow");
    T.state.activeId = child2.id;
    w.render();
    fireDblClick(rowOf(d, id), w);
    w.selectEntry(outside.id);
    fireKeydown(d, w, "Enter", { shiftKey: true });
    assert(T.state.activeId === f.id, "no nearer ancestor holds an unfolded non-match: the root does");
    assert(T.state.selectedId === outside.id && rowOf(d, outside.id), "...with that line selected");
    w.navigateBack();
    assert(T.state.activeId === child2.id && T.currentViewEntries.some(e => e.id === id), "Back returns to the filter");

    T.state.levelFilter.add("WARN");
    w.render();
    fireDblClick(rowOf(d, id), w);
    const hidden = T.currentViewEntries.find(e => e.level !== "WARN");
    assert(hidden, "an unfolded line the level filter hides");
    w.selectEntry(hidden.id);
    fireKeydown(d, w, "Enter", { ctrlKey: true });
    assert(T.state.levelFilter.size === 0 && T.state.activeId === f.id && rowOf(d, hidden.id), "the level filter is cleared, it would have hidden the target");
    T.state.activeId = child2.id;
    T.state.levelFilter.add("WARN");
    w.render();
    w.selectEntry(id);
    fireKeydown(d, w, "Enter", { ctrlKey: true });
    assert(T.state.levelFilter.has("WARN"), "kept when the target passes it");
    T.state.levelFilter.clear();

    section("show-in-parent-and-log: row menu");
    T.state.activeId = child.id;
    w.render();
    fireContextMenu(rowOf(d, id), w);
    assert(d.querySelector("#ctxShowParent").style.display !== "none" && d.querySelector("#ctxShowLog").style.display !== "none", "both items on a filtered row");
    fireClick(d.querySelector("#ctxShowParent"), w);
    assert(T.state.activeId === parent.id && T.state.selectedId === id, "'Show in parent filter'");
    T.state.activeId = child.id;
    w.render();
    fireContextMenu(rowOf(d, id), w);
    fireClick(d.querySelector("#ctxShowLog"), w);
    assert(T.state.activeId === f.id && T.state.selectedId === id, "'Show in full log'");
    fireContextMenu(rowOf(d, id), w);
    assert(d.querySelector("#ctxShowLog").style.display === "none", "not offered on the full log itself");
    w.closeContextMenu();
  });

  await withApp(async (w, d, T) => {
    section("show-in-parent-and-log: Link view");
    const [sim] = LOGSIM.generateToStrings({ format: "default", scenarios: "motion", entries: 300, seed: 7 });
    const f = await w.addFile(sim.name, sim.text, () => {});
    const from = w.createFilterNode(f.id, "text", "Move requested");
    const to = w.createFilterNode(f.id, "text", "Position reached");
    const link = w.createLinkNode(from.id, to.id, "after", 1);
    T.state.activeId = link.id;
    w.render();
    const row = d.querySelector("#linkWrap .pair-row");
    assert(row, "the link view shows pairs");
    fireDblClick(row, w);
    assert(T.state.activeId === f.id && T.fhActiveTab === "filter", "double-click in the Link view: the full log");
    assert(rowOf(d, T.state.selectedId), "...at that entry");
  });

  await withApp(async (w, d, T) => {
    section("show-in-parent-and-log: plain-text root");
    const [sim] = LOGSIM.generateToStrings({ format: "plain", entries: 40, seed: 11 });
    await w.loadFileDescriptors([{ file: new w.File([sim.text], sim.name), handle: null }]);
    await waitFor(() => T.state.rootIds.length && T.state.nodes[T.state.rootIds[0]].entries.length);
    const f = T.state.nodes[T.state.rootIds[0]];
    const node = w.createFilterNode(f.id, "text", "e");
    T.state.activeId = node.id;
    w.render();
    w.applyFhView("filter");
    const id = T.currentViewEntries[1].id;
    fireDblClick(rowOf(d, id), w);
    assert(T.fhActiveTab === "highlight" && T.state.selectedId === id, "a text row's double-click still opens the editor");
  });
}

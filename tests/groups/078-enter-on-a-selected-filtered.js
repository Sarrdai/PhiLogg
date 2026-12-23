// GROUP 78 — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP 78 — Enter on a selected Filtered/Stacked row mirrors dblclick
   Origin: 2026-08-21, person request: with a single row selected in the
   Filtered view (or the Filtered pane of the Stacked view), Enter does what a
   double-click on that row does: it unfolds the lines around it in place.
   Left alone with a multi-selection active (no single obvious target row) and
   with focus on the tree.
   ============================================================ */
group(78);
await withApp(async (w, d, T) => {
  section("78. Enter on a selected Filtered/Stacked row mirrors dblclick (surroundings)");

  const f = await w.addFile("a.log", makeLog(0, 80), () => {});
  const node = w.createFilterNode(f.id, "text", "line 4");
  T.state.activeId = node.id;
  w.render();

  w.applyFhView("filter");
  const rows = () => T.currentViewEntries.length;
  const base = rows();
  const target = f.entries[4];
  w.selectEntry(target.id);
  assert(T.state.entriesView === "filter", "sanity: entriesView is \"filter\" after selecting a row in the Filtered view");
  fireKeydown(d, w, "Enter");
  assert(rows() > base && T.fhActiveTab === "filter", "Enter on the selected Filtered row unfolds its surroundings, same as a dblclick would");
  assert(T.state.selectedId === target.id && T.state.activeId === node.id, "...keeping the selection and the active node");
  fireKeydown(d, w, "Enter");
  assert(rows() === base, "Enter again closes them");

  w.applyFhView("stacked");
  w.selectEntry(target.id);
  fireKeydown(d, w, "Enter");
  assert(rows() > base, "Enter in Stacked's Filtered pane does the same");
  fireKeydown(d, w, "Enter");

  // Multi-selection active: Enter is a no-op (no single obvious target row).
  w.applyFhView("filter");
  w.selectEntry(target.id);
  T.state.logMultiSelect = new Set([f.entries[4].id, f.entries[40].id]);
  fireKeydown(d, w, "Enter");
  assert(rows() === base && T.fhActiveTab === "filter", "Enter with a multi-selection active does nothing");

  // Focus on the tree: Enter's existing tree behaviour is untouched.
  T.state.logMultiSelect = new Set();
  T.state.focusRegion = "tree";
  fireKeydown(d, w, "Enter");
  assert(rows() === base && T.fhActiveTab === "filter", "Enter on the tree still runs its own filter-node behaviour");
});

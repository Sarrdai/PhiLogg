// GROUP 118 — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP 118 — Cross-view jumps preserve the on-screen offset
   Origin: person-requested — a double-click from the extraction table into the
   Filtered view keeps the entry at the same height on screen instead of
   centring it.
   ============================================================ */
group(118);
await withApp(async (w, d, T) => {
  section("118c. revealInFilteredView (extraction table double-click) preserves the source row's on-screen offset into the Filter view too");

  const f = await w.addFile("a.log", makeLog(0, 60), () => {});
  const extractNode = w.createFilterNode(f.id, "text", "message [*:int]");
  T.state.activeId = extractNode.id;
  w.render();
  w.applyFhView("table");
  const tableBody = d.querySelector("#tableBody");
  const extractScroll = d.querySelector("#extractScroll");

  const entry = f.entries[30];
  assert(T.extractRowsData[30] && T.extractRowsData[30].entry.id === entry.id, "sanity: extraction row 30 is entry 30 (extract pattern matches every row)");
  extractScroll.scrollTop = 30 * 28; // bring row 30 into the virtualized window (clientHeight stubbed to 400, EXTRACT_ROW_HEIGHT default 28)
  w.renderExtractVisibleRows();
  const tr = d.querySelector('.extract-gutter[data-row="30"]').closest("tr");
  assert(tr, "sanity: entry 30's extraction row is rendered");
  tr.getBoundingClientRect = () => ({ top: 80, left: 0, right: 800, bottom: 108, width: 800, height: 28, x: 0, y: 80 });

  w.revealInFilteredView(entry, tr, extractScroll);
  assert(T.state.activeId === extractNode.id, "sanity: stayed on the extraction node (its own Filtered pane), no jump to the plain file");
  const newIdx = T.currentViewEntries.findIndex(e => e.id === entry.id);
  assert(newIdx === 30, "sanity: entry 30 is at index 30 in the node's own filtered view (the pattern matches every row)");
  const expectedScrollTop = 30 * 28 - 80;
  assert(tableBody.scrollTop === expectedScrollTop,
    "Filter view scrolled so entry 30 keeps its 80px on-screen offset from the extraction table, got " + tableBody.scrollTop + " expected " + expectedScrollTop);
});

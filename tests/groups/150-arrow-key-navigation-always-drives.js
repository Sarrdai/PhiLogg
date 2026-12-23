// GROUP 150 — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP 150 — Arrow keys always drive the visible pane
   Origin: person-reported — after switching tabs the arrow keys still moved
   the selection in the hidden pane.
   ============================================================ */
group(150);
await withApp(async (w, d, T) => {
  section("150. Arrow keys follow the visible pane (Text / Filtered)");

  const [plain] = LOGSIM.generateToStrings({ format: "plain", entries: 300, seed: 4 });
  await w.loadFileDescriptors([{ file: new w.File([plain.text], "notes.txt"), handle: null }]);
  const fNode = () => Object.values(T.state.nodes).find(n => n.type === "file" && n.name === "notes.txt");
  await waitFor(() => fNode() && fNode().entries.length);
  const f = fNode();
  T.state.activeId = f.id;
  w.render();
  const tableBody = d.querySelector("#tableBody");
  const RH = 19; // text rows
  const VIEWPORT = 400; // clientHeight stub, see withApp

  /* ---------- #fhTabs button: Filtered -> Text ---------- */
  w.applyFhView("filter");
  w.selectEntry(T.currentViewEntries[200].id, { scroll: true, index: 200 });
  const tableScrollBefore = tableBody.scrollTop;
  assert(tableScrollBefore > 0, "sanity: the Filtered pane really scrolled to entry 200, got " + tableScrollBefore);

  fireClick(d.querySelector('#fhTabs .view-tab[data-fh-tab="highlight"]'), w);
  for (let i = 0; i < 20; i++) fireKeydown(d, w, "ArrowUp");
  const hIdx = T.currentHighlightViewEntries.findIndex(e => e.id === T.state.selectedId);
  assert(hIdx === 180, "20x ArrowUp walked the selection 20 lines up the Text tab's list, got " + hIdx);
  assert(tableBody.scrollTop === tableScrollBefore,
    "the hidden Filtered pane was left alone, got " + tableBody.scrollTop);

  /* ---------- revealFilteredView(): tree click on a filter node ---------- */
  const filterNode = w.createFilterNode(f.id, "text", "a");
  w.render();
  w.applyFhView("highlight");

  fireClick(d.querySelector('.tree-row[data-node-id="' + filterNode.id + '"]'), w);
  assert(T.fhActiveTab === "filter", "sanity: the tree click revealed the Filtered pane (revealFilteredView)");

  w.selectEntry(T.currentViewEntries[100].id, { scroll: true, index: 100 });
  T.state.focusRegion = "entries"; // the tree click gave the tree focus (GROUP 345); back to the log rows
  fireKeydown(d, w, "ArrowUp");
  const movedIdx = T.currentViewEntries.findIndex(e => e.id === T.state.selectedId);
  assert(movedIdx === 99, "ArrowUp moves through the Filtered pane's own list, got " + movedIdx);
  const rowTop = movedIdx * RH;
  assert(rowTop >= tableBody.scrollTop && rowTop + RH <= tableBody.scrollTop + VIEWPORT,
    "the Filtered pane keeps the selected row inside its viewport (scrollTop " + tableBody.scrollTop + ", row top " + rowTop + ")");
});

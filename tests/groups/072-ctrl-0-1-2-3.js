// GROUP 72 — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP 72 — Ctrl+0/1/2/3(/4) tree/Log-view shortcuts + Enter
   Origin: this session (2026-08-21), FEATURE_BACKLOG.md "Shortcuts to
   switch between Tree and Filter view", REVISED twice same session per
   person-requested follow-up feedback, and again on 2026-09-05
   (person-requested): Ctrl+0 focuses the filter tree at whichever node is
   ALREADY active — a filter included, not just its root file — so arrow
   keys continue navigating from wherever the person currently is (an even
   earlier pass jumped up to the active node's root FILE instead, which
   undid exactly that); falls back to the first root file only if nothing's
   active yet. Ctrl+1-4 (jumpToViewTab/currentViewTabsList) no longer mirror
   fixed Full/Filtered/Stacked toggle buttons — they jump POSITIONALLY
   through whichever tabs the View Selector currently shows, same order:
   with a plain (non-extraction) node that's just [Patterns, Filtered], so
   Ctrl+3/4 are no-ops there; Ctrl+1/2 still open Full/Filtered and focus
   the entries pane for arrow-key navigation.
   ============================================================ */
group(72);
await withApp(async (w, d, T) => {
  section("72. Ctrl+0/1/2/3/4 tree/Log-view shortcuts + Enter");

  const f = await w.addFile("a.log", makeLog(0, 5), () => {});
  const filterA = w.createFilterNode(f.id, "text", "message");
  w.render();

  // Ctrl+0: focus the tree at whichever node is ALREADY active — a filter
  // stays the active node, it does NOT jump up to its root file.
  T.state.activeId = filterA.id;
  fireKeydown(d, w, "0", { ctrlKey: true });
  assert(T.state.activeId === filterA.id, "Ctrl+0 keeps the already-active FILTER active, doesn't jump up to its root file");
  assert(T.state.focusRegion === "tree", "Ctrl+0 switches focus to the tree");

  T.state.activeId = null;
  fireKeydown(d, w, "0", { ctrlKey: true });
  assert(T.state.activeId === f.id, "Ctrl+0 with no active node falls back to the first root file");

  // Ctrl+1: Patterns is the leftmost View Selector tab (2026-09-26, GROUP 288).
  w.applyFhView("filter");
  fireKeydown(d, w, "1", { ctrlKey: true });
  assert(T.fhActiveTab === "patterns", "Ctrl+1 opens the Patterns tab (leftmost)");

  // Ctrl+2: opens Filtered and focuses it for arrow-key navigation.
  fireKeydown(d, w, "2", { ctrlKey: true });
  assert(T.fhActiveTab === "filter", "Ctrl+2 opens the Filtered view");
  assert(T.state.focusRegion === "entries", "...and focuses it for arrow-key navigation");
  const beforeSelect = T.state.selectedId;
  fireKeydown(d, w, "ArrowDown");
  assert(T.state.selectedId !== beforeSelect, "ArrowDown moves the selection there");

  // Ctrl+3: this node isn't extraction-capable, so position 3 (Table) is
  // disabled — a silent no-op.
  const beforeCtrl4 = { tab: T.fhActiveTab };
  fireKeydown(d, w, "3", { ctrlKey: true });
  assert(T.fhActiveTab === beforeCtrl4.tab, "Ctrl+3 on a disabled Table slot is a no-op");

  // Enter on an active FILTER node while the tree has focus reveals the Filtered
  // view from the Text tab (plain-text root only).
  const [plain] = LOGSIM.generateToStrings({ format: "plain", entries: 60, seed: 4 });
  await w.loadFileDescriptors([{ file: new w.File([plain.text], "notes.txt"), handle: null }]);
  const file = () => Object.values(T.state.nodes).find(n => n.type === "file" && n.name === "notes.txt");
  await waitFor(() => file() && file().entries.length);
  const txtFilter = w.createFilterNode(file().id, "text", "a");
  T.state.activeId = txtFilter.id;
  w.render();
  w.applyFhView("highlight");
  T.state.focusRegion = "tree";
  fireKeydown(d, w, "Enter");
  assert(T.fhActiveTab === "filter", "Enter on an active filter node (tree focus) reveals the Filtered view");
  assert(T.state.focusRegion === "entries", "...and switches focus to the entries pane");

  // Enter on a FILE node (not a filter) is a no-op for the view switch.
  T.state.activeId = file().id;
  w.render();
  w.applyFhView("highlight");
  T.state.focusRegion = "tree";
  fireKeydown(d, w, "Enter");
  assert(T.fhActiveTab === "highlight", "Enter on a file node (not a filter) leaves the Text tab showing");
  assert(T.state.focusRegion === "tree", "...and focus stays on the tree");
});

await withApp(async (w, d, T) => {
  section("72b. Ctrl+1-4 on an extraction-capable node jump positionally (Patterns/Filtered/Table/Plot)");

  const f = await w.addFile("a.log", makeLog(0, 5), () => {});
  const node = w.createFilterNode(f.id, "text", "message [*:int]");
  T.state.activeId = node.id;
  w.render();
  w.applyFhView("filter");

  fireKeydown(d, w, "3", { ctrlKey: true });
  assert(T.fhActiveTab === "table", "Ctrl+3 jumps to position 3 (Table), now that it is enabled");
  fireKeydown(d, w, "4", { ctrlKey: true });
  assert(T.fhActiveTab === "plot", "Ctrl+4 jumps to position 4 (Plot)");
  fireKeydown(d, w, "2", { ctrlKey: true });
  assert(T.fhActiveTab === "filter", "Ctrl+2 jumps back to position 2 (Filtered)");
  fireKeydown(d, w, "1", { ctrlKey: true });
  assert(T.fhActiveTab === "patterns", "Ctrl+1 jumps to position 1 (Patterns)");
  fireKeydown(d, w, "5", { ctrlKey: true });
  assert(T.fhActiveTab === "patterns", "Ctrl+5 is a no-op on a log root — only 4 tabs exist");
});

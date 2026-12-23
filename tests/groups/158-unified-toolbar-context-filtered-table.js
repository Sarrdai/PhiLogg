// GROUP 158 — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP 158 — Unified toolbar: the views as one tab group
   (docs/archive/ui-implementation-plan.md). Table/Plot stay in the DOM and
   visible but carry `disabled` whenever the active node has no extractable
   wildcards (nodeHasExtractableWildcards). #contextToolbar (the Text tab's
   own toolbar) shows only on the Text tab.
   ============================================================ */
group(158);
await withApp(async (w, d, T) => {
  section("158a. Table/Plot tabs: always present, DISABLED without wildcards, enabled once the node has them");

  const f = await w.addFile("a.log", makeLog(0, 5), () => {});
  const plain = w.createFilterNode(f.id, "text", "message");
  T.state.activeId = plain.id;
  w.render();

  // Person-requested (this session): Table/Plot stay in #fhTabs but render
  // DISABLED when the active node has nothing to tabulate/plot — so the filter
  // buttons to their right don't jump sideways as tabs appear/disappear
  // (reverses the earlier "omit entirely" decision — see renderViewTabs).
  let tableTab = () => [...d.querySelectorAll("#fhTabs .view-tab")].find(b => b.dataset.fhTab === "table");
  let plotTab = () => [...d.querySelectorAll("#fhTabs .view-tab")].find(b => b.dataset.fhTab === "plot");
  assert(tableTab() && plotTab(), "Table/Plot tabs are present in the DOM even for a plain text filter node");
  assert(tableTab().disabled && plotTab().disabled, "...but rendered disabled (no [*:...]/[*] wildcards to tabulate/plot)");
  assert(w.nodeHasExtractableWildcards(plain) === false, "sanity: nodeHasExtractableWildcards agrees");

  const extractNode = w.createFilterNode(f.id, "text", "message [*:int]");
  assert(w.nodeHasExtractableWildcards(extractNode) === true, "an extract node with a real [*:int] wildcard is capable");
  T.state.activeId = extractNode.id;
  w.render();
  // A never-before-activated node lands on Filtered by default now
  // (applyActivationView) — explicitly switch to Table for the rest of
  // this test, which is about the tab-visibility/table-content checks
  // below, not about the activation-view default itself (see Group 161).
  w.applyFhView("table");
  assert(T.fhActiveTab === "table", "sanity: the Table tab is showing (explicit switch)");
  assert(tableTab() && !tableTab().disabled, "Table tab is now enabled once the active node has wildcards");
  assert(plotTab() && !plotTab().disabled, "Plot tab is enabled too");
  assert(d.querySelector("#extractHead th"), "the extraction table itself actually rendered/populated");

  // A bare "extract" pattern with no wildcards at all compiles to nothing
  // (compileExtractPattern returns null with zero columns) — Table/Plot go
  // disabled again and the node falls back to the Filtered tab instead of
  // landing on a dead Table tab.
  const emptyExtract = w.createFilterNode(f.id, "text", "just plain text, no wildcards");
  T.state.activeId = emptyExtract.id;
  w.render();
  assert(T.fhActiveTab === "filter", "an extract node with no wildcards does NOT auto-jump to Table (nothing to show there)");
  assert(tableTab() && tableTab().disabled, "Table tab is present but disabled again for a wildcard-less extract pattern");
});

await withApp(async (w, d, T) => {
  section("158c. The Text tab shows its own toolbar, Filtered doesn't");

  const [plain] = LOGSIM.generateToStrings({ format: "plain", entries: 30, seed: 4 });
  await w.loadFileDescriptors([{ file: new w.File([plain.text], "notes.txt"), handle: null }]);
  const fNode = () => Object.values(T.state.nodes).find(n => n.type === "file" && n.name === "notes.txt");
  await waitFor(() => fNode() && fNode().entries.length);
  const f = fNode();
  const node = w.createFilterNode(f.id, "text", "a");
  T.state.activeId = node.id;
  w.render();

  assert(T.fhActiveTab === "filter", "sanity: starts on Filtered");
  const pane = d.querySelector("#highlightWrap"); // holds #contextToolbar
  assert(pane.contains(d.querySelector("#contextToolbar")) && !isVisible(pane, w), "no Text toolbar while on the Filtered tab");

  w.applyFhView("highlight");
  assert(isVisible(pane, w) && isVisible(d.querySelector("#contextToolbar"), w), "the Text toolbar shows on the Text tab");
});

await withApp(async (w, d, T) => {
  section("158d. filterType merge follow-up: creating via the popup unlocks Table/Plot for the SAME node");

  // End-to-end (not the direct-API sanity Group 41 already covers): typing
  // a wildcard pattern and clicking the popup's one and only "Add filter"
  // button produces a "text" node whose Table/Plot tabs come up enabled
  // immediately, with no separate "extract" node/type anywhere.
  const f = await w.addFile("a.log", makeLog(0, 5), () => {});
  T.state.activeId = f.id;
  w.render();
  w.openFilterPopup();
  d.querySelector("#filterInput").value = "message [*:int]";
  fireInput(d.querySelector("#filterInput"), w);
  fireSubmit(d.querySelector("#filterForm"), w);
  const created = T.state.nodes[T.state.activeId];
  assert(created.filterType === "text", "the popup only ever creates 'text' nodes now");
  // A brand-new node lands on Filtered by default (applyActivationView) —
  // explicitly switch to Table, which is what this test is actually about
  // (Table/Plot enabled + real rows), not the activation-view default.
  w.applyFhView("table");
  const tabs = [...d.querySelectorAll("#fhTabs .view-tab")];
  assert(!!tabs.find(b => b.dataset.fhTab === "table") && !!tabs.find(b => b.dataset.fhTab === "plot"),
    "Table/Plot tabs exist for this same 'text' node");
  assert(d.querySelectorAll("#extractBody tr").length > 0, "and the extraction table actually rendered real rows");
});

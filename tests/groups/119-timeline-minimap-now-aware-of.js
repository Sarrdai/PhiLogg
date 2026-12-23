// GROUP 119 — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP 119 — Timeline minimap now aware of which fh pane (Filtered/Full) is
   actually on screen (this session, FEATURE_BACKLOG.md #8 + two same-day
   person-feedback follow-ups):
     a) Settings -> Behavior -> "Hide minimap's covered-timespan box in Full
        view" toggle (default OFF) hides #minimapFullRangeRect while the Full
        tab is active; Stacked layout and the Filtered tab are unaffected;
        showFhTab/applyFhView re-evaluate it immediately on every tab switch.
     b) #minimapRenderedRangeRect (updateMinimapRenderedRange) now sources
        from the Full view's own scroll/entries while its tab is active
        (not gated by minimapInteractive, a Filtered-view-only concept), and
        gained an explicit Link-view guard at its own top (renderHighlightView
        keeps running in the background during the Link view, so the rect
        can no longer rely on simply never being called then).
     c) The minimap's click-to-jump listener resolves against whichever pane
        is actually visible (currentHighlightViewEntries/selectHighlightEntry
        for the Full tab, currentViewEntries/selectEntry otherwise) instead
        of always jumping the Filtered view in the background.
   ============================================================ */
group(119);
await withApp(async (w, d, T) => {
  section("119b. Box #2 tracks the Text tab's own scroll while its tab is active (not gated by minimapInteractive), and stays hidden for the Link view regardless of last active tab");

  const [plain] = LOGSIM.generateToStrings({ format: "plain", entries: 100, seed: 4 });
  await w.loadFileDescriptors([{ file: new w.File([plain.text], "notes.txt"), handle: null }]);
  const fNode = () => Object.values(T.state.nodes).find(n => n.type === "file" && n.name === "notes.txt");
  await waitFor(() => fNode() && fNode().entries.length);
  const f = fNode();
  T.state.activeId = f.id;
  T.state.sortColumn = null;
  w.render();

  const renderedRect = d.querySelector("#minimapRenderedRangeRect");
  const fullRect = d.querySelector("#minimapFullRangeRect");
  const tableBody = d.querySelector("#tableBody");
  const highlightBody = d.querySelector("#highlightBody");
  w.applyFhView("filter");
  assert(!renderedRect.classList.contains("hidden"), "sanity: Box #2 visible in the Filtered tab (Group 34 covers its Filtered-view details)");

  // --- Text tab active: Box #2 now sources from highlightBody/currentHighlightViewEntries ---
  w.applyFhView("highlight");
  assert(!renderedRect.classList.contains("hidden"), "Box #2 stays visible once the Text tab is active");
  const fullX = parseFloat(fullRect.getAttribute("x")), fullW = parseFloat(fullRect.getAttribute("width"));
  assert(Math.abs(parseFloat(renderedRect.getAttribute("x")) - fullX) < 1,
    "at scrollTop 0, the Full-view rendered subset starts at the same left edge as the full range");

  highlightBody.scrollTop = 50 * 28; // ROW_HEIGHT=28, ~halfway down 100 rows
  w.updateMinimapRenderedRange();
  const midX = parseFloat(renderedRect.getAttribute("x"));
  assert(midX > fullX + fullW * 0.2,
    "scrolling the Text tab's OWN container moves Box #2's left edge meaningfully to the right, got " + midX.toFixed(1));

  tableBody.scrollTop = 0; // the (currently invisible) Filtered table's own scroll must have no effect
  w.updateMinimapRenderedRange();
  assert(Math.abs(parseFloat(renderedRect.getAttribute("x")) - midX) < 1,
    "Box #2 ignores the Filtered view's own (invisible) scroll position while the Text tab is active");

  // --- No column sort exists in the Text tab: an active Filtered-table sort must not block Box #2 there ---
  T.state.sortColumn = "level";
  w.render(); // recomputes minimapInteractive = false — a Filtered-view-only concept
  assert(T.fhActiveTab === "highlight", "sanity: the Text tab is still the active one (activeId didn't change, so render() didn't auto-reveal the Filtered tab)");
  assert(!d.querySelector("#minimapRenderedRangeRect").classList.contains("hidden"),
    "an active column sort does not hide Box #2 while the Text tab is active — minimapInteractive is Filtered-view-only");
  T.state.sortColumn = null;
  w.render();

  // --- Link view: Box #2 stays hidden ---
  const linkLines = [];
  for (let i = 0; i < 10; i++) {
    const label = i % 2 === 0 ? "REF" : "TARGET";
    linkLines.push(`2024-01-15 10:00:${String(i).padStart(2, "0")},000\tINFO\t"main"\tFoo.cs\tline 0\t[DoWork]\t"${label} ${i}"`);
  }
  const fB = await w.addFile("linked.log", linkLines.join("\n") + "\n", () => {});
  const refNode = w.createFilterNode(fB.id, "text", "REF");
  const targetNode = w.createFilterNode(fB.id, "text", "TARGET");
  const linkNode = w.createLinkNode(refNode.id, targetNode.id, "after", 1);
  T.state.activeId = linkNode.id;
  w.render();
  assert(d.querySelector("#linkWrap").style.display !== "none", "sanity: the Link view is what's rendering");
  assert(d.querySelector("#minimapRenderedRangeRect").classList.contains("hidden"),
    "Box #2 stays hidden for the Link view — no virtualization there");
  w.updateMinimapRenderedRange();
  assert(d.querySelector("#minimapRenderedRangeRect").classList.contains("hidden"), "...even when explicitly re-evaluated");
});

await withApp(async (w, d, T) => {
  section("119c. Click-to-jump on the minimap resolves against whichever pane is actually visible (Text tab -> Text tab, Filtered tab -> Filtered view)");

  const [plain] = LOGSIM.generateToStrings({ format: "plain", entries: 60, seed: 4 });
  await w.loadFileDescriptors([{ file: new w.File([plain.text], "notes.txt"), handle: null }]);
  const fNode = () => Object.values(T.state.nodes).find(n => n.type === "file" && n.name === "notes.txt");
  await waitFor(() => fNode() && fNode().entries.length);
  const f = fNode();
  T.state.activeId = f.id;
  T.state.sortColumn = null;
  w.render();

  const svg = d.querySelector("#timelineMinimapSvg");
  const highlightBody = d.querySelector("#highlightBody");

  // --- Filtered tab active: click resolves against currentViewEntries/selectEntry (unchanged behavior) ---
  svg.dispatchEvent(new w.MouseEvent("click", { bubbles: true, clientX: w.minimapTsToX(f.entries[10].ts), clientY: 10 }));
  assert(T.state.selectedId === f.entries[10].id, "Filtered tab active: click selects the nearest entry in the Filtered view");

  // --- Text tab active: click must resolve against the Text tab instead ---
  w.applyFhView("highlight");
  T.state.selectedId = null;
  highlightBody.scrollTop = 0; // the tab switch anchors on the row selected above
  svg.dispatchEvent(new w.MouseEvent("click", { bubbles: true, clientX: w.minimapTsToX(f.entries[40].ts), clientY: 10 }));
  assert(T.state.selectedId === f.entries[40].id, "Text tab active: click selects the nearest entry in the Text tab's own entries");
  assert(highlightBody.scrollTop > 0, "...and the Text tab's own container actually scrolled to bring entry 40 into view");
});

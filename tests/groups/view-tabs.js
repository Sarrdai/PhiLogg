// GROUP view-tabs — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP view-tabs — which view tabs a file has
   A log file has Patterns|Filtered|Table|Plot (Ctrl+1..4), a plain-text file
   Patterns|Text|Filtered|Table|Plot (Ctrl+1..5). Every way of asking for the
   Text tab on a log file lands on Filtered. There is no "Context" view and no
   "Stacked" layout anywhere.
   ============================================================ */
group("view-tabs");

async function viewTabsFiles(w, T) {
  const [plain] = LOGSIM.generateToStrings({ format: "plain", entries: 60, seed: 4 });
  const log = await w.addFile("app.log", makeLog(0, 40), () => {});
  await w.loadFileDescriptors([{ file: new w.File([plain.text], "notes.txt"), handle: null }]);
  const find = () => Object.values(T.state.nodes).find(n => n.type === "file" && n.name === "notes.txt");
  await waitFor(() => find() && find().entries.length);
  return { log, txt: find() };
}

await withApp(async (w, d, T) => {
  section("view-tabs a. Tab lists and Ctrl+N for a log and a plain-text root");
  await waitForFormatConfig(T);
  const { log, txt } = await viewTabsFiles(w, T);
  const tabs = () => [...d.querySelectorAll("#fhTabs .view-tab")].map(b => b.dataset.fhTab);
  const labels = () => [...d.querySelectorAll("#fhTabs .view-tab")].map(b => b.textContent.trim());
  const ctrl = n => fireKeydown(d, w, String(n), { ctrlKey: true });

  T.state.activeId = w.createFilterNode(log.id, "text", "message [*:int]").id;
  w.render();
  assert(tabs().join() === "patterns,filter,table,plot", "log root: no Text tab, got " + tabs());
  ["patterns", "filter", "table", "plot"].forEach((tab, i) => {
    ctrl(i + 1);
    assert(T.fhActiveTab === tab, "log root: Ctrl+" + (i + 1) + " opens " + tab + ", got " + T.fhActiveTab);
  });

  T.state.activeId = w.createFilterNode(txt.id, "text", "[*:int]").id;
  w.render();
  assert(tabs().join() === "patterns,highlight,filter,table,plot", "text root: the Text tab sits before Filtered, got " + tabs());
  assert(labels()[1] === "Text", "it is labelled Text, got " + labels()[1]);
  ["patterns", "highlight", "filter", "table", "plot"].forEach((tab, i) => {
    ctrl(i + 1);
    assert(T.fhActiveTab === tab, "text root: Ctrl+" + (i + 1) + " opens " + tab + ", got " + T.fhActiveTab);
  });
});

await withApp(async (w, d, T) => {
  section("view-tabs b. Asking for the Text tab on a log file lands on Filtered");
  await waitForFormatConfig(T);
  const { log, txt } = await viewTabsFiles(w, T);
  const onFiltered = () => T.fhActiveTab === "filter" && isVisible(d.querySelector("#filterSlot"), w) && !isVisible(d.querySelector("#highlightWrap"), w);
  const goText = () => { T.state.activeId = txt.id; w.render(); w.applyFhView("highlight"); assert(T.fhActiveTab === "highlight", "sanity: on the Text tab"); };

  goText();
  T.state.activeId = log.id;
  w.render();
  assert(onFiltered(), "switching to a log file from the Text tab shows Filtered, got " + T.fhActiveTab);

  goText();
  T.nodeLastView.set(log.id, "highlight");
  T.state.activeId = log.id;
  w.render();
  assert(onFiltered(), "a log node remembered on the Text tab shows Filtered, got " + T.fhActiveTab);

  w.applyFhView("highlight");
  assert(onFiltered(), "selecting the Text view on a log file shows Filtered");

  w.applyViewParam("text");
  assert(onFiltered(), "?view=text on a log file shows Filtered");
});

await withApp(async (w, d, T) => {
  section("view-tabs c. The assistant's show_view: \"log\" is the root file's Filtered view, \"text\" only exists for plain text");
  await waitForFormatConfig(T);
  const { log, txt } = await viewTabsFiles(w, T);
  const logFilter = w.createFilterNode(log.id, "text", "message 1");
  const txtFilter = w.createFilterNode(txt.id, "text", "a");

  let r = llmRun(w, "show_view", { nodeId: logFilter.id, view: "log" });
  assert(!r.error && T.state.activeId === log.id && T.fhActiveTab === "filter", "\"log\" shows the whole file in Filtered, got " + JSON.stringify(r.result || r.error));

  r = llmRun(w, "show_view", { nodeId: logFilter.id, view: "text" });
  assert(r.error && /plain-text/.test(r.error), "\"text\" on a log file is refused, got " + JSON.stringify(r.result || r.error));

  r = llmRun(w, "show_view", { nodeId: txtFilter.id, view: "text" });
  assert(!r.error && T.state.activeId === txtFilter.id && T.fhActiveTab === "highlight", "\"text\" shows the Text tab, got " + JSON.stringify(r.result || r.error));
});

await withApp(async (w, d, T) => {
  section("view-tabs d. No \"Context\" view or \"Stacked\" layout in the tabs, settings or shortcuts");
  await waitForFormatConfig(T);
  const { txt } = await viewTabsFiles(w, T);
  T.state.activeId = txt.id;
  w.render();
  fireClick(d.querySelector("#btnSettings"), w);
  const gone = /\bstacked\b|context view|context tab|context and filtered|context\/filtered/i;
  const textOf = sel => {
    const root = d.querySelector(sel);
    assert(!!root, sel + " exists");
    return root.textContent + " " + [...root.querySelectorAll("[title]")].map(e => e.title).join(" ");
  };
  ["#fhTabs", "#settingsSectionBehavior", "#shortcutBindingsList"].forEach(sel => {
    const hit = textOf(sel).match(gone);
    assert(!hit, sel + " does not mention " + (hit && hit[0]));
  });
  assert(!d.querySelector("#settingsFhLayout") && !d.querySelector("#fhSplitResizer") && !d.querySelector("#highlightRows"),
    "the layout setting, the split resizer and the log list of the old view are gone");
});

await withApp(async (w, d, T) => {
  section("view-tabs e. The Text tab's hit ids are memoized per node and result; a link node marks the entries under its pairs");
  const f = await w.addFile("a.log", makeLog(0, 100), () => {});
  const err = w.createFilterNode(f.id, "level", ["ERROR"]);
  const first = w.contextMatchesAndGaps(err);
  assert(first.matchIds.size === 20, "the ids of the 20 ERROR entries, got " + first.matchIds.size);
  assert(w.contextMatchesAndGaps(err) === first, "a repeat call returns the same object");
  f.tail = { pending: "" };
  w.appendTailText(f, makeLog(200, 10));
  delete f.tail;
  w.invalidateCachesForRoots([f.id]);
  const after = w.contextMatchesAndGaps(err);
  assert(after !== first && after.matchIds.size === 22, "a changed result rebuilds it, got " + after.matchIds.size);

  const a = w.createFilterNode(f.id, "text", "message 1");
  const b = w.createFilterNode(f.id, "text", "message 2");
  const link = w.createLinkNode(a.id, b.id, "after", 1);
  const pairs = w.getEntries(link.id);
  assert(pairs.length > 0, "sanity: the link has pairs");
  const ids = w.contextMatchesAndGaps(link).matchIds;
  assert(pairs.every(p => !ids.has(p.id)) && [...ids].every(id => f.entries.some(e => e.id === id)) && ids.size > pairs.length,
    "a link node's ids are the file entries behind the pairs, not the synthetic pair ids (" + ids.size + " for " + pairs.length + " pairs)");
});

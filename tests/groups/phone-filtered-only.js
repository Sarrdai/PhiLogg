// GROUP phone-filtered-only — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP phone-filtered-only — the phone shows only Filtered
   Origin: 2026-10-04 (phone usability test). phoneEnforceTab ran only at the
   end of render(), but a card dblclick / Enter on a plain-text file reach
   revealInHighlightView -> showFhTab directly. revealInHighlightView returns
   on phone and applyFhView coerces every view to "filter" there.
   ============================================================ */
group("phone-filtered-only");

await withApp(async (w, d, T) => {
  await waitForFormatConfig(T);
  const sim = LOGSIM.generateToStrings({ format: "plain", scenarios: ["basic"], entries: 300, seed: 41 })[0];
  await w.loadFileDescriptors([{ file: new w.File([sim.text], "notes.txt"), handle: null }]);
  await waitFor(() => Object.values(T.state.nodes).some(n => n.type === "file" && n.entries.length));
  const f = Object.values(T.state.nodes).find(n => n.type === "file");
  T.state.activeId = f.id;
  w.render();
  const card = id => d.querySelector('#tableRows .log-row[data-entry-id="' + id + '"]');
  const onFiltered = () => T.fhActiveTab === "filter" && !d.getElementById("highlightWrap").classList.contains("fh-active");

  section("phone-filtered-only a. Desktop: a double-click opens the Text tab");
  w.innerWidth = 1440; w.dispatchEvent(new w.Event("resize"));
  w.applyFhView("filter");
  w.render();
  fireDblClick(card(T.currentViewEntries[3].id), w);
  assert(T.fhActiveTab === "highlight", "desktop dblclick on a text file's line opens Text, got " + T.fhActiveTab);
  w.applyFhView("filter");
  w.render();

  section("phone-filtered-only b. Phone: card dblclick stays on Filtered");
  w.innerWidth = 390; w.dispatchEvent(new w.Event("resize"));
  assert(onFiltered(), "sanity: phone starts on Filtered");
  const e1 = T.currentViewEntries[5];
  fireClick(card(e1.id), w);
  fireDblClick(card(e1.id), w);
  assert(onFiltered(), "dblclick on a card stays on Filtered, got tab " + T.fhActiveTab);

  section("phone-filtered-only c. Phone: Enter on a selected row stays on Filtered");
  w.selectEntry(e1.id);
  T.state.focusRegion = "entries";
  fireKeydown(d, w, "Enter");
  assert(onFiltered(), "Enter does not open Text on phone, got tab " + T.fhActiveTab);
  assert(T.state.selectedId === e1.id, "selection untouched");

  section("phone-filtered-only d. Phone: applyFhView coerces every view to Filtered");
  for (const v of ["highlight", "table", "plot", "patterns"]) {
    w.applyFhView(v);
    assert(onFiltered(), "applyFhView(\"" + v + "\") ends on Filtered, got tab " + T.fhActiveTab);
  }
});

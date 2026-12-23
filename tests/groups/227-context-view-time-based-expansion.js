// GROUP 227 — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP 227 — Surroundings: TIME-based expansion step, an alternative unit
   for the "Lines revealed per step" mechanism (FEATURE_BACKLOG.md #79).
   contextExpandStepUnit ("entries" default | "time") governs what one step of
   unfolding means: a fixed line count, or a fixed contextExpandStepMs
   duration, so the number of lines one step reveals follows the log's
   density. The "… N lines" filler is a plain line count in both modes.
     a) the Settings row: the unit select shows/hides its two dependent step
        rows and persists; the ms and entries fields step, persist and clamp.
     b) unfolding in time mode: different counts on a sparse and a dense side
        for the same timespan, the "Show more" labels, and the "at least one
        line" clamp.
   ============================================================ */
group(227);
await withApp(async (w, d, T) => {
  section("227a. Settings: the unit select + its two dependent rows, and the ms field's stepper");

  assert(T.contextExpandStepUnit === "entries", "sanity: default unit is \"entries\" (preserves today's behavior)");
  assert(T.contextExpandStepMs === 500, "sanity: default timespan-per-step is 500ms");

  const unitSelect = d.querySelector("#settingsContextExpandStepUnit");
  const entriesRow = d.querySelector("#settingsContextExpandStepRow");
  const msRow = d.querySelector("#settingsContextExpandStepMsRow");
  assert(unitSelect && unitSelect.value === "entries", "Settings select starts on \"Entries\"");
  assert(isVisible(entriesRow, w) && !isVisible(msRow, w),
    "the entries-step row shows and the ms-step row hides by default");

  unitSelect.value = "time";
  unitSelect.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert(T.contextExpandStepUnit === "time", "changing the select drives contextExpandStepUnit");
  assert(w.localStorage.getItem("philogg-context-expand-step-unit") === "time", "...and persists it under its own key");
  assert(!isVisible(entriesRow, w) && isVisible(msRow, w),
    "switching to \"time\" flips which of the two rows is visible");

  unitSelect.value = "entries";
  unitSelect.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert(T.contextExpandStepUnit === "entries" && w.localStorage.getItem("philogg-context-expand-step-unit") === "entries",
    "switching back to \"entries\" persists too");
  assert(isVisible(entriesRow, w) && !isVisible(msRow, w), "...and flips the rows back to their default visibility");

  // Persisted flag honored on (re-)init, same path real boot uses — same
  // pattern GROUP 226a's minimapBinningMode coverage uses.
  w.localStorage.setItem("philogg-context-expand-step-unit", "time");
  w.initContextExpandStepUnitSetting();
  assert(T.contextExpandStepUnit === "time" && unitSelect.value === "time" && !isVisible(entriesRow, w) && isVisible(msRow, w),
    "re-hydrating from a persisted \"time\" value restores the select, the state, and both rows' visibility");
  w.localStorage.setItem("philogg-context-expand-step-unit", "entries");
  w.initContextExpandStepUnitSetting();
  assert(T.contextExpandStepUnit === "entries" && unitSelect.value === "entries" && isVisible(entriesRow, w) && !isVisible(msRow, w),
    "...and re-hydrating back from a persisted \"entries\" value restores the default");

  // --- the ms field: mirrors #settingsContextExpandStep's own Dec/Inc/typed/clamp coverage (GROUP 151f / 219b) ---
  const msInput = d.querySelector("#settingsContextExpandStepMs");
  assert(msInput.value === "500", "the ms field defaults to 500, got " + msInput.value);
  fireClick(d.querySelector("#settingsContextExpandStepMsInc"), w);
  assert(msInput.value === "600" && T.contextExpandStepMs === 600, "Inc nudges the field by its 100ms step AND drives contextExpandStepMs");
  fireClick(d.querySelector("#settingsContextExpandStepMsDec"), w);
  fireClick(d.querySelector("#settingsContextExpandStepMsDec"), w);
  assert(msInput.value === "400" && T.contextExpandStepMs === 400, "Dec nudges back down, two clicks = two 100ms steps");
  msInput.value = "1500";
  msInput.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert(T.contextExpandStepMs === 1500 && w.localStorage.getItem("philogg-context-expand-step-ms") === "1500",
    "a typed value is applied and persisted");
  msInput.value = "0";
  msInput.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert(T.contextExpandStepMs === 1 && msInput.value === "1",
    "...and clamped to a minimum of 1 (no upper cap, same as the Time-context-filter dialog's own ms fields), with the clamp reflected back into the field, got " + T.contextExpandStepMs);
});

await withApp(async (w, d, T) => {
  const stepInput = d.querySelector("#settingsContextExpandStep");
  assert(stepInput.value === "10", "the step defaults to 10 lines per direction, got " + stepInput.value);
  stepInput.value = "4";
  stepInput.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert(T.contextExpandStep === 4 && w.localStorage.getItem("philogg-context-expand-step") === "4", "a new step is applied and persisted");
  stepInput.value = "0";
  stepInput.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert(T.contextExpandStep === 1 && stepInput.value === "1", "...and clamped, with the clamp reflected back into the field, got " + T.contextExpandStep);

  section("227b. Unfolding in TIME mode — irregular-gap fixture");

  // Three matches ("hit0"/"hit1"/"hit2"), two gaps either side of the
  // middle one, deliberately built at DIFFERENT paces: gapA (indices 1-8)
  // is sparse — 300ms apart, except its LAST entry is pulled in to 2900ms
  // (900ms before "hit1") so a 500ms step still reaches exactly one of
  // them; gapB (indices 10-69) is dense — 10ms apart, 60 entries. The SAME
  // 500ms step (contextExpandStepMs) applied from the SAME jump target
  // (the middle match) therefore reveals a single entry on the sparse side
  // and fifty on the dense side — the "different entry count for a fixed
  // timespan, depending on local density" behavior this feature exists for.
  const pad2 = v => String(v).padStart(2, "0");
  const pad3 = v => String(v).padStart(3, "0");
  const lines = [];
  const push = (h, m, s, ms, msg) => lines.push(`2024-01-15 ${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(ms)}\tINFO\t"main"\tFoo.cs\tline 0\t[DoWork]\t"${msg}"`);
  const pushOffset = (offsetMs, msg) => push(10, 0, Math.floor(offsetMs / 1000), offsetMs % 1000, msg);

  pushOffset(0, "hit0"); // index 0 — match
  for (let i = 1; i <= 7; i++) pushOffset(300 * i, "gapA " + i); // indices 1-7: 300, 600, ..., 2100
  pushOffset(2900, "gapA 8"); // index 8 — pulled in close to "hit1", unlike the rest of gapA
  pushOffset(3200, "hit1"); // index 9 — match
  for (let i = 1; i <= 60; i++) pushOffset(3200 + 10 * i, "gapB " + i); // indices 10-69: 3210, ..., 3800
  pushOffset(4200, "hit2"); // index 70 — match

  const f = await w.addFile("irregular.log", lines.join("\n") + "\n", () => {});
  assert(f.entries.length === 71, "sanity: fixture has 71 entries, got " + f.entries.length);
  const hitFilter = w.createFilterNode(f.id, "text", "hit"); // matches hit0/hit1/hit2 only
  T.state.activeId = hitFilter.id;
  T.contextExpandStepUnit = "time";
  assert(T.contextExpandStepMs === 500, "sanity: default 500ms step, unchanged by this test");
  w.render();
  const at = i => T.currentViewEntries.findIndex(e => e.id === f.entries[i].id);
  const shown = () => f.entries.map((e, i) => i).filter(i => at(i) >= 0);
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const fillers = () => [...d.querySelectorAll("#tableRows .ctx-gap-placeholder")];
  const moreRows = () => fillers().filter(x => x.classList.contains("ctx-show-more"));

  w.toggleSurroundings(f.entries[9].id);
  // Sparse side: one entry within 500ms; dense side: fifty.
  assert(shown().join() === [0, ...range(8, 59), 70].join(),
    "the same 500ms reveals one entry on the sparse side and fifty on the dense one, got " + shown().join());

  w.setTableScrollLogical(0);
  w.renderVisibleRows();
  assert(moreRows().length === 1, "only the sparse side gets a 'Show more' step (the dense side's would reveal all that is left), got " + moreRows().length);
  const more = moreRows()[0];
  assert(more.textContent.includes("500ms"), "'Show more' is labelled with the duration, got " + more.textContent);
  assert(more.title.includes("500ms"), "...and so is its tooltip, got " + more.title);
  const gapRow = fillers().find(x => !x.classList.contains("ctx-show-more"));
  assert(gapRow && gapRow.textContent.includes("7") && !gapRow.textContent.includes("ms"),
    "the '… N lines' row is still a plain line count in time mode, got " + (gapRow && gapRow.textContent));

  fireClick(more, w);
  assert(shown().join() === [0, ...range(7, 59), 70].join(),
    "a step reveals at least one entry even when the time boundary falls short of it, got " + shown().join());
});

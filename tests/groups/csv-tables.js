// GROUP csv-tables — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function.

/* GROUP csv-tables — CSV/TSV files open as tables: detection of delimiter,
   header, decimal comma and time column, records with quoted line breaks, the
   Table/Plot views on the file node itself, filters below it, tailing, the
   options dialog, session cache and session files. Sample data from
   tools/log-sim (formats csv, tsv, measurement); a changed dialect is derived
   from those files. Origin: 2026-12-23 (person-requested). */
group("csv-tables");
const csvSim = (format, n, seed) => LOGSIM.generateToStrings({ format, entries: n, seed: seed || 3 })[0];
const csvLocal = ms => { const x = new Date(ms); return new Date(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate(), x.getUTCHours(), x.getUTCMinutes(), x.getUTCSeconds(), x.getUTCMilliseconds()).getTime(); };
const csvActivate = (w, T, id) => { T.state.activeId = id; w.render(); };
const csvHeads = d => [...d.querySelectorAll("#extractHead th")].map(th => th.textContent.replace(/\s+/g, " ").trim());

await withApp(async (w, d, T) => {
  section("csv-a. A simulator CSV file: rows, time, level, quoted line breaks; it opens in the Table view");
  await waitForFormatConfig(T);
  const file = csvSim("csv", 400);
  const g = LOGSIM.createGenerator({ format: "csv", seed: 3 });
  const gen = Array.from({ length: 400 }, () => g.next());
  const f = await w.addFile(file.name, file.text, () => {});
  const { spec, columns, timed, hasLevel } = w.csvOfNode(f);
  assert(spec.d === "," && timed && hasLevel && !spec.dc, "comma, time column and level column found: " + f.formatId);
  assert(columns.map(c => c.name).join() === file.text.split("\n")[0], "the header names the columns");
  assert(f.entries.length === 400 && f.entries.every((e, i) => e.ts === csvLocal(gen[i].ts) && e.level === ({ VERBOSE: "TRACE", NOTICE: "INFO" }[gen[i].level] || gen[i].level)), "every record is one entry with its time and level, got " + f.entries.length);
  const key = columns.find(c => c.name === "message").key;
  assert(f.entries.every((e, i) => e.fields[key] === [gen[i].msg].concat(gen[i].cont || []).join("\n").trim()) && gen.some(e => e.cont), "quoted cells keep commas, quotes and line breaks");
  assert(w.rebuildFileText(f) === file.text.replace(/\n$/, ""), "the file's text can be rebuilt from its entries");
  csvActivate(w, T, f.id);
  assert(d.querySelector("#extractBody tr"), "the table is on screen");
  const heads = csvHeads(d);
  assert(columns.every(c => heads.some(h => h.includes(c.name))), "one table column per CSV column: " + heads.join("|"));
  assert(!d.querySelector("#tableCsvOptionsBtn").classList.contains("hidden"), "the CSV options button shows");
  const types = Object.fromEntries(w.csvExtraction(f).columns.map(c => [c.name, c.type]));
  assert(types.temperature === "float" && types.duration_ms === "int" && types.logger === "text", "column types come from all values: " + JSON.stringify(types));
});

await withApp(async (w, d, T) => {
  section("csv-b. TSV, a headerless file and a time-descending file");
  await waitForFormatConfig(T);
  const tsv = csvSim("tsv", 120), csv = csvSim("csv", 120);
  const f = await w.addFile(tsv.name, tsv.text, () => {});
  const c = await w.addFile(csv.name, csv.text, () => {});
  assert(w.csvOfNode(f).spec.d === "\t" && f.entries.length === 120, "tab found");
  assert(f.entries.every((e, i) => JSON.stringify(e.fields) === JSON.stringify(c.entries[i].fields)), "the same cells as the comma file");
  const lines = tsv.text.trim().split("\n");
  lines[5] += "\tstray";
  const stray = await w.addFile("stray.tsv", lines.join("\n"), () => {});
  const cells = e => w.csvOfNode(stray).columns.map(c => e.fields[c.key]);
  assert(w.csvOfNode(stray).spec.w === 14 && JSON.stringify(cells(stray.entries[4])) === JSON.stringify(cells(f.entries[4]).map((v, i) => (i === 13 ? v + "\tstray" : v))), "one row with a stray delimiter moves no column: " + JSON.stringify(cells(stray.entries[4])));
  const bare = await w.addFile("bare.csv", csv.text.slice(csv.text.indexOf("\n") + 1), () => {});
  const bc = w.csvOfNode(bare);
  assert(bc.spec.h === undefined && bc.timed && bare.entries.length === 120, "no header: the first record is a row, the time column is still found");
  const one = LOGSIM.generateToStrings({ format: "csv", entries: 60, seed: 3, scenarios: "sensors" })[0].text.trim().split("\n");
  const desc = await w.addFile("desc.csv", [one[0]].concat(one.slice(1).reverse()).join("\n") + "\n", () => {});
  assert(desc.entries.every((e, i, a) => !i || e.ts >= a[i - 1].ts), "a newest-first file is put in time order");
  assert(w.rebuildFileText(desc) === [one[0]].concat(one.slice(1).reverse()).join("\n"), "… and still gives back its own row order");
});

await withApp(async (w, d, T) => {
  section("csv-c. Semicolon + decimal comma + text above the header, no clock time: row numbers; plot defaults");
  await waitForFormatConfig(T);
  const file = csvSim("measurement", 300);
  const f = await w.addFile(file.name, file.text, () => {});
  const csv = w.csvOfNode(f);
  assert(csv.spec.d === ";" && csv.spec.dc && csv.spec.p && !csv.timed && !csv.hasLevel, "dialect: " + f.formatId);
  assert(csv.columns.map(c => c.name).join() === "elapsed_s,channel,temperature,pressure,voltage" && f.entries.length === 300, "the header below the device lines names the columns");
  assert(f.entries.every((e, i) => e.ts === i + 1), "rows are numbered");
  csvActivate(w, T, f.id);
  assert(csvHeads(d).some(h => /^Row/.test(h)) && !csvHeads(d).some(h => h.startsWith("t (ms)")), "a Row column instead of the elapsed time");
  const ex = w.csvExtraction(f);
  assert(ex.columns.map(c => c.type).join() === "float,text,float,float,float", "decimal commas are numbers: " + ex.columns.map(c => c.type));
  assert(ex.valuesOf(f.entries[0]).every((v, i) => i === 1 || !v.includes(",")), "cells read as numbers");
  w.applyFhView("plot");
  assert(f.plotConfig && f.plotConfig.xCol === 0, "X is the rising elapsed_s column, got " + (f.plotConfig && f.plotConfig.xCol));
  assert(JSON.stringify(f.plotConfig.yCols) === "[2]", "Y is the first other varying number, got " + JSON.stringify(f.plotConfig.yCols));
  assert(d.querySelector("#plotSvg, #plotWrap svg") !== null, "a plot is drawn");
});

await withApp(async (w, d, T) => {
  section("csv-d. Filters below a CSV file narrow its table; 'Filter for' a cell");
  await waitForFormatConfig(T);
  const file = csvSim("measurement", 90);
  const f = await w.addFile(file.name, file.text, () => {});
  csvActivate(w, T, f.id);
  const td = d.querySelector('#extractBody td[data-col="1"]');
  td.dispatchEvent(new w.MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  const item = d.querySelector("#ctxCsvFilterValue");
  assert(!item.classList.contains("hidden") && item.textContent.includes("T1"), "the menu offers the cell's value: " + item.textContent);
  fireClick(item, w);
  const child = T.state.nodes[T.state.activeId];
  assert(child.type === "filter" && child.parentId === f.id && w.getEntries(child.id).length === 30, "a filter with channel = T1 is active: " + w.getEntries(child.id).length);
  assert(w.findExtractionAncestor(child) === f && d.querySelectorAll("#extractBody tr[data-row], #extractBody tr").length > 0, "it shows the file's table");
  assert([...d.querySelectorAll('#extractBody td[data-col="1"]')].every(x => x.textContent === "T1"), "only matching rows");
  const link = w.findExtractionAncestor(f);
  assert(link === f, "the file is its own extraction owner");
});

await withApp(async (w, d, T) => {
  section("csv-e. Tailing: whole rows, a half-written row, a header that comes alone");
  await waitForFormatConfig(T);
  const text = csvSim("csv", 80).text;
  const whole = await w.addFile("whole.csv", text, () => {});
  for (const cut of [40, 1500, 1507, 4000]) {
    const f = await w.addFile("tail-" + cut + ".csv", text.slice(0, cut), () => {});
    f.tail = f.tail || { pending: "" };
    f.tail.pending = f.tail.pending || "";
    for (let i = cut; i < text.length; i += 333) w.appendTailText(f, text.slice(i, i + 333));
    assert(f.entries.length === 80 && f.entries.every((e, i) => e.raw === whole.entries[i].raw && e.ts === whole.entries[i].ts), "cut at " + cut + ": same rows as in one go, got " + f.entries.length);
    assert(f.formatId === whole.formatId || cut < 4000, "cut at " + cut + ": the format holds");
  }
});

await withApp(async (w, d, T) => {
  section("csv-f. CSV options dialog, open as plain text and back");
  await waitForFormatConfig(T);
  const file = csvSim("csv", 60);
  const f = await w.addFile(file.name, file.text, () => {});
  csvActivate(w, T, f.id);
  fireClick(d.querySelector("#tableCsvOptionsBtn"), w);
  const dlg = d.querySelector("#csvOptionsDialog");
  assert(!dlg.classList.contains("hidden") && d.querySelector("#csvOptionsDelimiter").value === "," && d.querySelector("#csvOptionsTime").value === "0", "prefilled with what was detected");
  d.querySelector("#csvOptionsTime").value = "-1";
  d.querySelector("#csvOptionsTime").dispatchEvent(new w.Event("change", { bubbles: true }));
  fireClick(d.querySelector("#csvOptionsApply"), w);
  await waitFor(() => !w.csvOfNode(f).timed && f.entries.length === 60);
  assert(dlg.classList.contains("hidden") && f.entries[59].ts === 60, "time column off: rows are numbered");
  await w.openTableAsText(f);
  assert(f.entries.length === file.text.trim().split("\n").length && w.csvOfNode(f) === null, "as plain text: one entry per line");
  w.openCsvOptionsDialog(f.id);
  assert(!d.querySelector("#csvOptionsApply").disabled, "a text file can be read as a table");
  fireClick(d.querySelector("#csvOptionsApply"), w);
  await waitFor(() => !!w.csvOfNode(f) && f.entries.length === 60);
  assert(w.csvOfNode(f).timed, "detected anew");
  w.openCsvOptionsDialog(f.id);
  d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert(dlg.classList.contains("hidden"), "Escape closes it");
});

{
  const idb = new IDBFactory();
  let formatId;
  await withApp(async (w, d, T) => {
    section("csv-g. Session cache and session file keep the format and the table's settings");
    await waitForFormatConfig(T);
    const file = csvSim("measurement", 60);
    const f = await w.addFile(file.name, file.text, () => {});
    csvActivate(w, T, f.id);
    f.columnRenames = { 2: "temp" };
    f.ignoredColumns = [4];
    formatId = f.formatId;
    const snap = w.csvViewFieldsOf(f);
    assert(snap.columnRenames[2] === "temp" && snap.ignoredColumns[0] === 4, "view settings are collected");
    const data = JSON.parse(JSON.stringify(w.buildSessionExport([f.id], new Set([f.id]))));
    assert(data.files[0].csvFormat === formatId && data.files[0].csvView.columnRenames[2] === "temp", "the session file names the dialect and the settings");
    await w.persistFileNode(f, true);
    await w.persistMetaNow();
  }, { indexedDB: idb });
  await withApp(async (w, d, T) => {
    await waitForFormatConfig(T);
    await waitFor(() => T.state.rootIds.length === 1 && T.state.nodes[T.state.rootIds[0]].entries.length === 60);
    const f = T.state.nodes[T.state.rootIds[0]];
    assert(f.formatId === formatId, "restored under the same dialect");
    await waitFor(() => !!f.columnRenames);
    assert(f.columnRenames[2] === "temp" && f.ignoredColumns[0] === 4, "restored with its table settings");
  }, { indexedDB: idb });
}

await withApp(async (w, d, T) => {
  section("csv-h. What needs a time axis stays away from row-numbered tables; no merge offer on load");
  await waitForFormatConfig(T);
  const m = csvSim("measurement", 40), c = csvSim("csv", 40), log = LOGSIM.generateToStrings({ format: "default", entries: 40, seed: 3 })[0];
  const a = await w.addFile("a.csv", m.text, () => {});
  const b = await w.addFile("b.csv", c.text, () => {});
  const l = await w.addFile("c.log", log.text, () => {});
  assert(w.nodeIsRowNumbered(a.id) && !w.nodeIsRowNumbered(b.id) && !w.nodeIsRowNumbered(l.id), "only the measurement file has no time");
  const node = await w.mergeFiles([b.id, l.id]);
  assert(node.entries.length === 80 && !w.isCsvFormat(node.formatId), "a timed table merges into a log view");
  assert(w.isTableFileName("x.TSV.gz") && w.isTableFileName("x.tab") && !w.isTableFileName("x.csv.log"), "names");
});

await withApp(async (w, d, T) => {
  section("csv-i. Phone: no Table there, so the cards show the row's text and the hint");
  await waitForFormatConfig(T);
  const file = csvSim("measurement", 20);
  const f = await w.addFile(file.name, file.text, () => {});
  csvActivate(w, T, f.id);
  assert(!w.activeMessageVisible(), "desktop: the columns are enough");
  w.innerWidth = 390;
  w.applyLayoutTier();
  w.render();
  const card = d.querySelector("#tableBody .log-row .col-msg");
  assert(card && card.textContent === f.entries[0].raw, "the card shows the row, got " + (card && card.textContent));
  assert(d.querySelector("#phoneExtractHint").classList.contains("show"), "the hint names the wider screen");
});

await withApp(async (w, d, T) => {
  section("csv-j. Undo snapshot, a freshly opened session file and the assistant's columns");
  await waitForFormatConfig(T);
  const file = csvSim("measurement", 30);
  const f = await w.addFile(file.name, file.text, () => {});
  f.columnRenames = { 2: "temp" };
  assert(w.snapshotSubtree(f.id).csvView.columnRenames[2] === "temp", "the undo snapshot holds the table settings");
  const data = JSON.parse(JSON.stringify(w.buildSessionExport([f.id], new Set([f.id]))));
  const child = w.createFilterNode(f.id, "text", "T2");
  const ex = w.llmExtractRows(child);
  assert(ex && ex.rows.length === 10 && ex.columns.length === 5, "rows of a filter below the file, got " + (ex && ex.rows.length));
  assert(ex.columns[2].name === "temperature" && ex.columns[2].restrict[0] === w.csvOfNode(f).columns[2].key, "a column is addressed by its name and field: " + JSON.stringify(ex.columns[2]));
  await w.runSessionImport(data, { fresh: true });
  const node = T.state.nodes[T.state.rootIds[T.state.rootIds.length - 1]];
  assert(node !== f && node.formatId === f.formatId && node.entries.length === 30 && node.columnRenames[2] === "temp", "the session file opens the table with its settings");
});

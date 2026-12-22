// GROUP plot-split-series — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* GROUP plot-split-series — backlog #127: Line/Bar/Scatter draw one series per
   value of a word/text column ("Split series by"): grouping, the 12-series
   limit, the legend toggle, several Y columns, normalize, tooltip, chip menu,
   persistence; and 3D's default axes (the first three numeric columns).
   Sample data: tools/log-sim "sensors", "motion" and "position". */
group("plot-split-series");

if (groupSelected()) {
  const open = async (w, T, scenario, pattern, entries) => {
    const [file] = LOGSIM.generateToStrings({ format: "default", scenarios: [scenario], entries, seed: 3 });
    const f = await w.addFile(file.name, file.text, () => {});
    const node = w.createFilterNode(f.id, "text", pattern);
    T.state.activeId = node.id;
    w.render();
    w.applyFhView("plot");
    return { f, node };
  };
  const helpers = (w, d) => ({
    sel: (id, v) => { const e = d.querySelector(id); e.value = String(v); e.dispatchEvent(new w.Event("change", { bubbles: true })); },
    type: t => fireClick(d.querySelector('.plot-type-btn[data-type="' + t + '"]'), w),
    legend: () => [...d.querySelectorAll("#plotSplitLegend .plot-legend-item")],
    names: () => [...d.querySelectorAll("#plotSplitLegend .plot-legend-text")].map(e => e.textContent),
  });
  const SENSOR = "Sensor [*:word] temperature=[*:float] C pressure=[*:float] bar voltage=[*:float] V";

  await withApp(async (w, d, T) => {
    const { sel, type, legend, names } = helpers(w, d);
    const { f, node } = await open(w, T, "sensors", SENSOR, 90);

    section("plot-split-series a. select, grouping, legend");
    const select = d.querySelector("#plotSplitSelect");
    assert(select && [...select.options].map(o => o.textContent).join("|") === "None|Sensor (word)", "None + the word column only, got " + (select && select.innerHTML));
    assert(T.plotConfig.splitCol === null && !legend().length && d.querySelector("#plotSplitLegend").classList.contains("hidden"), "default None: no split legend");
    assert(select.closest(".plot-field").previousElementSibling.querySelector("#plotYList"), "the select sits directly under the Y axis control");
    sel("#plotSplitSelect", 0);
    const rows = T.extractRowsData;
    const firstSeen = [...new Set(rows.map(r => r.values[0]))];
    assert(firstSeen.length === 3 && names().join() === firstSeen.join(), "one legend button per value in order of first appearance, got " + names());
    const series = T.plotLastSeries;
    assert(series.length === 3 && new Set(series.map(s => s.color)).size === 3, "three series, three colours");
    series.forEach((s, i) => {
      const own = rows.map((r, ri) => [r, ri]).filter(([r]) => r.values[0] === firstSeen[i]).map(([, ri]) => ri);
      assert(s.pts.map(p => p.rowIndex).join() === own.join(), "series " + firstSeen[i] + " connects its own rows in row order");
    });
    assert(T.plotMarkOps.filter(o => o.kind === "path").length === 3 && !T.plotMarkOps.some(o => o.kind === "area"), "three lines, no area fill");
    assert(!d.querySelector("#plotSvg rect"), "no second legend in the SVG");
    assert(/temperature \[C\]/.test(d.querySelector('#plotSvg [data-axis="y"]').textContent), "one Y column keeps its axis title");

    section("plot-split-series b. legend toggle hides a series, axes stay");
    const domain = () => JSON.stringify([T.plotLastRender.xDomainMin, T.plotLastRender.xDomainMax, T.plotLastRender.yDomainMin, T.plotLastRender.yDomainMax]);
    const before = domain(), allPoints = T.plotHoverPoints.length;
    const btn = legend()[1];
    assert(btn.tagName === "BUTTON" && btn.getAttribute("aria-pressed") === "true", "a real button, pressed");
    fireClick(btn, w);
    assert(legend()[1] === btn && btn.getAttribute("aria-pressed") === "false", "same button (focus survives), now not pressed");
    assert(T.plotLastSeries.length === 2 && domain() === before, "series hidden, domain unchanged");
    const hiddenRows = new Set(series[1].pts.map(p => p.rowIndex));
    assert(T.plotHoverPoints.length === allPoints - hiddenRows.size && !T.plotHoverPoints.some(h => hiddenRows.has(h.rowIndex)), "hidden points are not hit");
    assert(w.visiblePlotPoints().length === T.plotHoverPoints.length, "point count leaves hidden series out");
    assert(w.getPlotViewportEntries().length === T.plotHoverPoints.length, "'visible in the plot' leaves hidden series out");
    assert(node.plotConfig.splitHidden.length === 1, "hidden series stored in the plot config");

    section("plot-split-series c. tooltip line");
    const hit = T.plotHoverPoints[0];
    const svg = d.querySelector("#plotSvg");
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: T.plotLastRender.W, height: T.plotLastRender.H, right: T.plotLastRender.W, bottom: T.plotLastRender.H });
    w.dispatchEvent(new w.MouseEvent("mousemove", { bubbles: true, clientX: hit.px, clientY: hit.py }));
    const tip = d.querySelector("#plotTooltip");
    assert(!tip.classList.contains("hidden") && /Sensor: T\d/.test(tip.textContent) && /temperature/.test(tip.textContent), "tooltip names the value, got " + tip.textContent);

    section("plot-split-series d. several Y columns, normalize");
    fireClick(legend()[1], w);
    const cb = d.querySelector('#plotYList input[data-col="2"]');
    cb.checked = true; cb.dispatchEvent(new w.Event("change", { bubbles: true }));
    assert(T.plotLastSeries.length === 6 && names()[0] === firstSeen[0] + " \u00b7 temperature" && names()[1] === firstSeen[0] + " \u00b7 pressure", "value x Y series, got " + names());
    assert(!d.querySelector('#plotSvg [data-axis="y"]'), "no single Y title with two Y columns");
    fireClick(legend()[0], w);
    assert(T.plotLastSeries.length === 5 && legend()[1].getAttribute("aria-pressed") === "true", "only that value/column pair is hidden");
    fireClick(d.querySelector("#plotNormalize"), w);
    assert(T.plotConfig.normalize === true && T.plotLastSeries.every(s => {
      const ys = s.pts.map(p => p.y);
      return Math.abs(Math.min(...ys)) < 1e-9 && Math.abs(Math.max(...ys) - 1) < 1e-9;
    }), "each split series is normalized on its own");
    fireClick(d.querySelector("#plotNormalize"), w);
    type("bar");
    const bars = T.plotHoverPoints.filter(h => h.kind === "bar");
    assert(Math.abs(bars[0].bw - ((T.plotLastRender.plotW / rows.length) * 0.35 - 1)) < 0.01 || bars[0].bw === 1, "bar slots are per Y column, not per value, got " + bars[0].bw);
    type("line");

    section("plot-split-series e. persistence: clone, filter JSON, session cache");
    const want = JSON.stringify([node.plotConfig.splitCol, node.plotConfig.splitHidden]);
    const got = n => JSON.stringify([n.plotConfig.splitCol, n.plotConfig.splitHidden]);
    assert(node.plotConfig.splitCol === 0 && node.plotConfig.splitHidden.length === 1, "sanity");
    T.state.clipboard = { id: node.id, mode: "copy" };
    T.state.activeId = f.id;
    w.pasteClipboard();
    assert(got(T.state.nodes[f.children[f.children.length - 1]]) === want, "copy keeps split and hidden series");
    const branch = w.serializeFilterBranch(node.id);
    const anchor = w.createFilterNode(f.id, "text", "Sensor");
    const s = d.createElement("script");
    s.textContent = "loadFilterTargetId = " + JSON.stringify(anchor.id) + ";";
    d.body.appendChild(s);
    w.importFilterJson(JSON.stringify({ format: "philogg-filters", version: 2, activeRef: branch.activeRef, roots: branch.roots }));
    assert(got(T.state.nodes[anchor.children[anchor.children.length - 1]]) === want, "export/import keeps them");
    const { roots } = w.serializeFilterTreeForCache(f);
    const cacheFile = { id: w.uid("n"), type: "file", name: "c", children: [], entries: f.entries, cacheKey: "ck" };
    T.state.nodes[cacheFile.id] = cacheFile;
    w.materializeCachedFilters(cacheFile, roots);
    assert(cacheFile.children.map(id => T.state.nodes[id]).some(n => n.plotConfig && got(n) === want), "session cache keeps them");

    section("plot-split-series f. missing column falls back to None; scatter: Color by off");
    T.state.activeId = node.id;
    w.render();
    w.applyFhView("plot");
    node.plotConfig.splitCol = 9;
    w.renderPlotControls(); w.renderPlotChart();
    assert(d.querySelector("#plotSplitSelect").value === "" && !legend().length && T.plotLastSeries.length === 2, "unknown column: None");
    sel("#plotSplitSelect", 0);
    type("scatter");
    sel("#plotSplitSelect", "");
    sel("#plotColorSelect", 2);
    sel("#plotSplitSelect", 0);
    const color = d.querySelector("#plotColorSelect");
    assert(color.disabled && color.title && !d.querySelector("#plotColorMapSelect"), "Color by disabled with a reason while split");
    assert(T.plotLastSeries.length === 3 && new Set(T.plotHoverPoints.map(h => h.seriesColor)).size === 3, "split colours win");
    sel("#plotSplitSelect", "");
    assert(!d.querySelector("#plotColorSelect").disabled && d.querySelector("#plotColorMapSelect"), "Color by back without split");
    sel("#plotSplitSelect", 0);
    type("heatmap");
    assert(!d.querySelector("#plotSplitSelect") && d.querySelector("#plotSplitLegend").classList.contains("hidden"), "no split for value charts");

    section("plot-split-series g. chip menu and S badge");
    type("line");
    sel("#plotSplitSelect", "");
    const chip = () => d.querySelector('#extractPatternView .pattern-chip[data-col="0"]');
    const item = re => [...d.querySelectorAll("#plotRoleMenu .ctx-item")].find(i => re.test(i.textContent));
    assert(!chip().querySelector(".pattern-role"), "no badge without split");
    fireClick(chip(), w);
    assert(item(/Split by Sensor/), "menu offers Split by");
    fireClick(item(/Split by Sensor/), w);
    assert(T.plotConfig.splitCol === 0 && chip().querySelector(".pattern-role").textContent === "S" && d.querySelector("#plotSplitSelect").value === "0", "split on, S badge, select follows");
    fireClick(chip(), w);
    fireClick(item(/Stop splitting/), w);
    assert(T.plotConfig.splitCol === null && !chip().querySelector(".pattern-role"), "Stop splitting");
  });

  await withApp(async (w, d, T) => {
    const { sel, legend, names } = helpers(w, d);
    await open(w, T, "motion", "Position reached axis=[*:int] actual=[*:float] job=[*:word]", 200);
    section("plot-split-series h. at most 12 series, the most frequent values");
    const job = T.extractColumns.find(c => c.name === "job").colIndex;
    const distinct = new Set(T.extractRowsData.map(r => r.values[job])).size;
    assert(distinct > 12, "sanity: many values, got " + distinct);
    sel("#plotSplitSelect", job);
    assert(legend().length === 12, "12 legend entries, got " + legend().length);
    assert(d.querySelector(".plot-legend-note").textContent === "+ " + (distinct - 12) + " more values, not shown", "note, got " + d.querySelector(".plot-legend-note").textContent);
    assert(new Set(T.plotLastSeries.map(s => s.color)).size === 12, "12 different colours");
    // most frequent wins: repeat one late value
    const last = T.extractRowsData[T.extractRowsData.length - 1].values[job];
    T.extractRowsData.slice(-4).forEach(r => { r.values[job] = last; });
    w.renderPlotChart();
    assert(names().includes(last), "the most frequent value is shown");
    T.extractRowsData.forEach((r, i) => { if (i < 30) r.values[job] = ""; });
    w.renderPlotChart();
    assert(names()[0] === "(empty)", "an empty value reads (empty), got " + names()[0]);
  });

  await withApp(async (w, d, T) => {
    const { sel, type } = helpers(w, d);
    const { node } = await open(w, T, "position", "Position update x=[*:float] y=[*:float] z=[*:float]", 40);
    section("plot-split-series i. 3D default axes");
    const timeX = T.plotConfig.xCol;
    assert(!d.querySelector("#plotSplitSelect"), "no word column, no split select");
    type("3d");
    assert(T.plotConfig.xCol === 0 && T.plotConfig.yCols[0] === 1 && T.plotConfig.zCol === 2, "x, y, z, got " + [T.plotConfig.xCol, T.plotConfig.yCols, T.plotConfig.zCol]);
    type("line");
    assert(T.plotConfig.xCol === timeX, "back on Line the time column is X again");
    type("3d");
    sel("#plotZSelect", -2);
    type("line"); type("3d");
    assert(node.plotConfig.zCol === -2 && node.plotConfig.xCol === 0, "a stored choice wins");
  });
}

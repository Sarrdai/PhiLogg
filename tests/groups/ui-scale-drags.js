// GROUP ui-scale-drags — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP ui-scale-drags — drag gestures, drag overlays and plot marks follow
   the pointer at every UI scale; column resize and wheel zoom redraw once per
   frame
   Origin: 2026-12-22 (review). The UI scale is a root zoom: clientX/Y and
   getBoundingClientRect are visual px, style lengths layout px. jsdom has no
   layout, so each box is stubbed as <layout box> * zoom.
   ============================================================ */
group("ui-scale-drags");

// Stubs el's box from layout px at zoom z.
const usdBox = (el, left, top, width, height, z) => {
  el.getBoundingClientRect = () => ({ left: left * z, top: top * z, width: width * z, height: height * z, right: (left + width) * z, bottom: (top + height) * z, x: left * z, y: top * z });
};

await withApp(async (w, d, T) => {
  const [file] = LOGSIM.generateToStrings({ scenarios: ["bursts", "basic"], entries: 3000, seed: 5 });
  const f = await w.addFile("usd.log", file.text, () => {});
  T.state.activeId = f.id;
  w.render();
  w.innerWidth = 1800;
  w.innerHeight = 1200;
  const $ = id => d.getElementById(id);
  const px = (el, side) => parseFloat(el.style[side]);
  const near = (x, y) => Math.abs(x - y) < 0.6;
  const fire = (el, type, x, y) => el.dispatchEvent(new w.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }));

  for (const scale of [100, 150]) {
    const z = scale / 100;
    w.applyFontScale(scale);

    section("ui-scale-drags a. " + scale + "%: column resize");
    const handle = d.querySelector('.col-resize-handle[data-col="location"]');
    T.state.columnWidths.location = 190;
    w.applyRowGrid();
    fire(handle, "mousedown", 500, 10);
    fire(w, "mousemove", 500 + 100 * z, 10);
    const grid = () => d.documentElement.style.getPropertyValue("--row-grid");
    assert(near(T.state.columnWidths.location, 290), "100 layout px of pointer travel widen the column by 100, got " + T.state.columnWidths.location);
    assert(!grid().includes("290px"), "the grid is not rewritten inside the mousemove");
    fire(w, "mousemove", 500 + 110 * z, 10);
    fire(w, "mouseup", 500 + 110 * z, 10);
    assert(grid().includes("300px"), "mouseup applies the final width at once, got " + grid());

    section("ui-scale-drags b. " + scale + "%: sidebar, detail panel");
    const sidebar = $("sidebar"), detail = $("detailPanel");
    usdBox(sidebar, 0, 0, 300, 700, z);
    fire($("sidebarResizer"), "mousedown", 300 * z, 100);
    fire(w, "mousemove", 400 * z, 100);
    fire(w, "mouseup", 400 * z, 100);
    assert(near(px(sidebar, "width"), 400), "sidebar grows by the drag, got " + sidebar.style.width);
    usdBox(detail, 300, 500, 900, 200, z);
    w.toggleDetailCollapsed(false);
    fire($("detailResizer"), "pointerdown", 600, 500 * z);
    fire(w, "pointermove", 600, 420 * z);
    fire(w, "pointerup", 600, 420 * z);
    assert(near(px(detail, "height"), 280), "detail panel grows by the drag, got " + detail.style.height);

    section("ui-scale-drags c. " + scale + "%: minimap tooltip, drag band, draft, burst overlay");
    const svg = d.querySelector("#timelineMinimapSvg");
    usdBox($("timelineMinimap"), 300, 50, 800, 80, z);
    usdBox(svg, 300, 70, 800, 49, z);
    w.minimapDiscardDraft();
    w.render();
    const y = 90 * z;
    fire(svg, "mousemove", 500 * z, y);
    assert(near(px($("timelineMinimapTooltip"), "left"), 200), "tooltip under the pointer, got " + $("timelineMinimapTooltip").style.left);
    assert(px($("minimapBursts"), "top") === 20 && px($("minimapBursts"), "height") === 49, "burst overlay covers the svg, got " + $("minimapBursts").style.top + "/" + $("minimapBursts").style.height);
    const band = $("timelineMinimapDragRect");
    fire(svg, "pointerdown", 500 * z, y);
    fire(w, "pointermove", 900 * z, y);
    assert(px(band, "top") === 20 && px(band, "height") === 49, "drag band covers the svg, got " + band.style.top + "/" + band.style.height);
    assert(near(px(band, "left"), 200) && near(px(band, "width"), 400), "drag band between press and pointer, got " + band.style.left + "+" + band.style.width);
    fire(w, "pointerup", 900 * z, y);
    assert(px(band, "top") === 20 && px(band, "height") === 49, "draft rect covers the svg");
    w.minimapDiscardDraft();
  }
  w.applyFontScale(100);
});

await withApp(async (w, d, T) => {
  const [file] = LOGSIM.generateToStrings({ format: "default", entries: 200, seed: 7, scenarios: "position" });
  const f = await w.addFile("usd-position.log", file.text, () => {});
  w.render();
  T.state.activeId = f.id;
  T.state.activeId = w.createFilterNode(f.id, "text", "Position update x=[*:float] y=[*:float] z=[*:float]").id;
  w.render();
  w.applyFhView("plot");
  Object.assign(T.plotConfig, { type: "scatter", xCol: 0, yCols: [1], colorCol: null, normalize: false });
  w.renderPlotControls();
  const $ = id => d.getElementById(id);
  const svg = $("plotSvg"), area = $("plotChartArea"), canvas = $("plotMarksCanvas"), tip = $("plotTooltip");

  for (const scale of [100, 150]) {
    const z = scale / 100;
    w.applyFontScale(scale);
    usdBox(area, 100, 200, 800, 400, z);
    usdBox(svg, 110, 205, 780, 390, z);
    w.renderPlotChart();

    section("ui-scale-drags d. " + scale + "%: plot marks canvas, tooltip, box select");
    assert(["left", "top", "width", "height"].map(s => parseFloat(canvas.style[s])).join() === "10,5,780,390", "canvas CSS box = the svg's, in layout px, got " + canvas.style.cssText);
    const r = T.plotLastRender, hit = T.plotHoverPoints[50];
    const client = (vx, vy) => ({ bubbles: true, cancelable: true, button: 0, clientX: (110 + vx * 780 / r.W) * z, clientY: (205 + vy * 390 / r.H) * z });
    w.plotHandleHoverMove(new w.MouseEvent("mousemove", client(hit.px, hit.py)));
    assert(!tip.classList.contains("hidden"), "hovering a point shows the tooltip");
    const ax = 10 + hit.px * 780 / r.W;
    assert(Math.abs(Math.abs(parseFloat(tip.style.left) - ax) - 12) < 0.6 || parseFloat(tip.style.left) < ax, "tooltip next to the pointer, got " + tip.style.left + " for x " + ax);
    const start = client(r.left + 20, r.top + 20), end = client(r.left + 120, r.top + 90);
    svg.dispatchEvent(new w.MouseEvent("mousedown", start));
    w.dispatchEvent(new w.MouseEvent("mousemove", end));
    const box = $("plotDragRect");
    assert(Math.abs(parseFloat(box.style.left) - (10 + (r.left + 20) * 780 / r.W)) < 0.6 && Math.abs(parseFloat(box.style.width) - 100 * 780 / r.W) < 0.6,
      "box select starts at the press and spans the drag, got " + box.style.left + "+" + box.style.width);
    w.dispatchEvent(new w.MouseEvent("mouseup", end));
    d.getElementById("plotZoomResetBtn").click();

    section("ui-scale-drags e. " + scale + "%: wheel zoom accumulates and redraws once per frame");
    const before = T.plotLastRender;
    const at = client(before.left + before.plotW / 2, before.top + before.plotH / 2);
    for (let i = 0; i < 3; i++) svg.dispatchEvent(new w.WheelEvent("wheel", Object.assign({ deltaY: -100 }, at)));
    assert(T.plotLastRender === before, "no redraw inside the wheel events");
    await waitFor(() => T.plotLastRender !== before);
    const ratio = (T.plotLastRender.xDomainMax - T.plotLastRender.xDomainMin) / (before.xDomainMax - before.xDomainMin);
    assert(Math.abs(ratio - Math.pow(0.85, 3)) < 1e-6, "all three notches apply, got span ratio " + ratio);
    d.getElementById("plotZoomResetBtn").click();
  }
  w.applyFontScale(100);
});

await withApp(async (w, d, T) => {
  section("ui-scale-drags f. viewport units in the CSS follow the UI scale");
  const css = [...d.querySelectorAll("style")].map(s => s.textContent).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  const bare = css.match(/\b\d+v[hw]\b(?! \/ var\(--ui-zoom, 1\))/g);
  assert(!bare, "every vh/vw is divided by --ui-zoom, found " + bare);
  w.applyFontScale(150);
  assert(d.documentElement.style.getPropertyValue("--ui-zoom") === "1.5", "--ui-zoom is the scale factor");
  w.applyFontScale(100);
});

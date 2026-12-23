// GROUP bulk-bar-narrow — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP bulk-bar-narrow — the multi-selection bar drops labels instead of
   overlapping them
   Origin: 2026-12-22. Buttons shrank under their content at the default sidebar
   width. jsdom has no layout, so the bar's overflow is stubbed.
   ============================================================ */
group("bulk-bar-narrow");

await withApp(async (w, d, T) => {
  section("bulk-bar-narrow. labels go one by one: Mute, Link…, then OR, AND last");
  const f = await w.addFile("a.log", makeLog(0, 20), () => {});
  const a = w.createFilterNode(f.id, "text", "message 1");
  const b = w.createFilterNode(f.id, "text", "message 2");
  T.state.activeId = a.id;
  T.state.multiSelect = new Set([a.id, b.id]);
  w.render();
  const bar = d.getElementById("sidebarToolbar");
  const btn = x => bar.querySelector('[data-multi-action="' + x + '"]');
  const hidden = () => ["mute", "link", "or", "and"].filter(x => btn(x).classList.contains("stb-icon-only"));
  assert(hidden().length === 0, "wide enough: all labels");
  assert(["mute", "link", "or", "and"].every(x => btn(x).getAttribute("aria-label") && btn(x).querySelector(".stb-lbl")), "every button keeps a name");
  // Overflow disappears once `need` labels are hidden.
  let need = 0;
  Object.defineProperty(bar, "clientWidth", { configurable: true, get: () => 270 });
  Object.defineProperty(bar, "scrollWidth", { configurable: true, get: () => bar.querySelectorAll(".stb-icon-only").length < need ? 300 : 270 });
  for (const [n, want] of [[1, "mute"], [2, "mute,link"], [3, "mute,link,or"], [4, "mute,link,or,and"], [0, ""]]) {
    need = n;
    w.fitSidebarBulkBar();
    assert(hidden().join() === want, "needs " + n + " hidden: " + want + " (got " + hidden().join() + ")");
  }
});

// GROUP filter-all-columns — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP filter-all-columns — "Search in" says what no chip means
   Origin: 2026-12-22. With no column chip selected every column is searched;
   the row now says "all columns" until one is picked.
   ============================================================ */
group("filter-all-columns");

await withApp(async (w, d, T) => {
  section("filter-all-columns. muted text while no chip is selected");
  const f = await w.addFile("a.log", makeLog(0, 20), () => {});
  T.state.activeId = f.id;
  w.openFilterPopup();
  const hint = d.getElementById("filterAllColumns");
  const chip = d.querySelector("#filterColumnChips .column-chip");
  assert(hint.textContent === "all columns" && !hint.classList.contains("hidden"), "shown with no chip selected");
  fireClick(chip, w);
  assert(hint.classList.contains("hidden"), "gone once a chip is selected");
  fireClick(chip, w);
  assert(!hint.classList.contains("hidden"), "back when it is deselected");
});

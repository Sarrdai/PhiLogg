// GROUP start-screen-clean — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP start-screen-clean — the reduced start screen: no frame, icon,
   explanation or shortcut hints; one plain line per recent entry, removal
   by touch long-press with Undo. Origin: 2026-12-22 (person-requested,
   mockup "PhiLogg Startbildschirm" variant A).
   ============================================================ */
group("start-screen-clean");

await withApp(async (w, d, T) => {
  await w.recentFilesIdle();
  const es = d.querySelector("#emptyState"), start = d.querySelector("#startRecent");
  const rows = () => [...start.querySelectorAll(".recent-row")];
  const names = () => rows().map(r => r.querySelector(".rr-name").textContent).join();
  const shown = sel => w.getComputedStyle(d.querySelector(sel)).display !== "none";

  section("start-screen-clean a. only heading, buttons and the drop line");
  assert(es.classList.contains("start") && !shown("#emptyState .empty-icon"), "no icon on the start screen");
  assert(es.querySelector("p").textContent === "Or drop files and folders anywhere.", "one short line of text");
  assert(!es.querySelector("kbd") && !/stays? on/i.test(es.textContent), "no shortcut hints, no 'stays on this computer'");

  section("start-screen-clean b. recent rows: one line, details in the tooltip");
  await w.recordRecent({ kind: "file", name: "a.log", localPath: "/var/log/a.log" });
  await w.recordRecent({ kind: "file", name: "b.log", size: 10 });
  await w.recordRecent({ kind: "file", name: "c.log", size: 20 });
  assert(names() === "c.log,b.log,a.log" && !start.querySelector(".rr-badge"), "three rows without badges, got " + names());
  assert(rows()[1].title === "Reopen b.log · opens the file picker", "tooltip announces the picker, got " + rows()[1].title);
  w.getRecentFiles()[2].missing = true;
  w.renderRecentLists();
  assert(rows()[2].querySelector(".rr-when").textContent === "Not found" && rows()[2].classList.contains("missing"), "missing: 'Not found' in place of the time");
  assert(!rows()[2].title.includes("picker"), "missing: no picker note");

  section("start-screen-clean c. long-press removes with Undo, right-click does not");
  const ctx = () => new w.MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  rows()[1].dispatchEvent(ctx());
  await w.recentFilesIdle();
  assert(names() === "c.log,b.log,a.log", "a mouse right-click removes nothing");
  w.eval("longPressFired = true");
  rows()[1].dispatchEvent(ctx());
  w.eval("longPressFired = false");
  await w.recentFilesIdle();
  assert(names() === "c.log,a.log", "long-press removes the entry, got " + names());
  fireClick(d.querySelector("#copyToast .toast-action"), w);
  await w.recentFilesIdle();
  assert(names() === "c.log,b.log,a.log", "Undo puts it back in place, got " + names());
  assert((await w.cacheStoreOp("recentFiles", "readonly", s => s.getAll())).length === 3, "...and into the store");

  section("start-screen-clean d. phone: no drop line, no x");
  d.body.classList.add("layout-phone");
  assert(!shown("#emptyState p") && !shown("#startRecent .rr-x") && !shown("#startRecent .rr-sub"), "drop line, x and directory are hidden");
  d.body.classList.remove("layout-phone");
}, { indexedDB: new IDBFactory() });

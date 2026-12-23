// GROUP 202 — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP 202 — Clickable file paths: on/off toggle (.toggle-filepaths)
   Origin: person-requested. A toolbar button turns linkifyPaths on/off,
   default ON, persisted like every other display toggle
   (localStorage["philogg-file-path-links-enabled"]).
   ============================================================ */
group(202);
await withApp(async (w, d, T) => {
  section("202a. .toggle-filepaths: sits in the Filtered toolbar, defaults ON, persists across a click");

  const btns = [...d.querySelectorAll(".toggle-filepaths")];
  assert(btns.length === 1 && btns[0].closest("#filteredToolbar"), "one copy, in #filteredToolbar, got " + btns.length);
  assert(btns.every(b => isVisible(b, w)), "it is visible");
  assert(btns.every(b => b.classList.contains("active")) && T.filePathLinksEnabled === true,
    "clickable file paths default ON");
  assert(btns.every(b => b.innerHTML.includes("<svg")), "it carries an icon of its own");

  fireClick(btns[0], w);
  assert(!T.filePathLinksEnabled && btns.every(b => !b.classList.contains("active")),
    "clicking it flips the state");
  assert(w.localStorage.getItem("philogg-file-path-links-enabled") === "0", "state persisted as off");

  fireClick(btns[0], w);
  assert(T.filePathLinksEnabled && btns.every(b => b.classList.contains("active")), "clicking again turns it back on");
  assert(w.localStorage.getItem("philogg-file-path-links-enabled") === "1", "...persisted as on again");
});

await withApp(async (w, d, T) => {
  section("202b. the toggle actually gates rendering in the log rows");

  const f = await w.addFile("a.log", makeLog(0, 3, { msgPrefix: "wrote to /var/log/app.log ok" }), () => {});
  T.state.activeId = f.id;
  w.render();

  assert(d.querySelector("#tableRows .fp-candidate"), "Table view: a candidate renders while the toggle is on");

  fireClick(d.querySelector(".toggle-filepaths"), w);
  assert(!d.querySelector("#tableRows .fp-candidate"), "off: no candidate spans in the Table view — plain markFieldHtml output only");
  assert(d.querySelector("#tableRows .col-msg").textContent.includes("/var/log/app.log"),
    "...the path text itself is still there, just not wrapped/linkified");

  fireClick(d.querySelector(".toggle-filepaths"), w);
  assert(d.querySelector("#tableRows .fp-candidate"),
    "turning it back on restores the candidates");
});

await withApp(async (w, d, T) => {
  section("202c. desktop build: verification is cached — a path seen on several rows costs one pathExists() call");

  let pathExistsCalls = 0;
  w.philogg.pathExists = () => { pathExistsCalls++; return Promise.resolve(true); };

  const f = await w.addFile("a.log", makeLog(0, 3, { msgPrefix: "wrote to /var/log/app.log ok" }), () => {});
  T.state.activeId = f.id;
  w.render();
  await new Promise(r => setTimeout(r, 0));

  const tableSpan = d.querySelector("#tableRows .fp-candidate");
  const spans = d.querySelectorAll("#tableRows .fp-candidate");
  assert(spans.length === 3 && [...spans].every(x => x.classList.contains("fp-verified")) && tableSpan.classList.contains("fp-verified"),
    "the same path renders verified on every row");
  assert(pathExistsCalls === 1, "...from a single shared pathExists() call, not one per row, got " + pathExistsCalls);
}, { philogg: { getPathForFile: () => null, revealPath: () => {}, revealLocalUrl: () => {}, listSystemFonts: () => Promise.resolve([]), pathExists: () => Promise.resolve(true) } });

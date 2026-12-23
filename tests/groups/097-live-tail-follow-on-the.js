// GROUP 97 — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP 97 — Re-clicking the active filter reveals the Filtered view
   Origin: person-reported — clicking an already-selected filter in the tree
   left the user on the other tab, because state.activeId does not change and
   the reveal-on-activation check never fired.
   ============================================================ */
group(97);
await withApp(async (w, d, T) => {
  section("103. Re-clicking the already-active filter in the tree (after leaving for the Text tab) still reveals the Filtered view");

  const [plain] = LOGSIM.generateToStrings({ format: "plain", entries: 60, seed: 4 });
  await w.loadFileDescriptors([{ file: new w.File([plain.text], "notes.txt"), handle: null }]);
  const file = () => Object.values(T.state.nodes).find(n => n.type === "file" && n.name === "notes.txt");
  await waitFor(() => file() && file().entries.length);
  const nodeA = w.createFilterNode(file().id, "text", "a");
  T.state.activeId = nodeA.id;
  w.render();

  const rowFor = id => [...d.querySelectorAll(".tree-row")].find(r => r.dataset.nodeId === id);

  assert(T.fhActiveTab === "filter", "sanity: selecting the filter starts out on the Filtered tab");
  w.applyFhView("highlight");
  assert(T.fhActiveTab === "highlight", "sanity: left for the Text tab");

  // activeId is already nodeA — clicking its own tree row again does NOT
  // change state.activeId, so render()'s activeId-changed check
  // (lastActiveIdForReveal) alone would never fire. Regression for the bug
  // where clicking an already-selected filter left the user stuck elsewhere.
  fireClick(rowFor(nodeA.id), w);
  assert(T.state.activeId === nodeA.id, "sanity: activeId unchanged — same filter clicked again");
  assert(T.fhActiveTab === "filter", "re-clicking the already-active filter still jumps back to Filtered");
});

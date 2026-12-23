// GROUP 18 — loaded by philogg.regression.test.js (tests/README.md →
// "Group files"): runs inside its main async function, so every harness
// helper (withApp, waitFor, assert, section, fs, path, ...) is in scope.

/* ============================================================
   GROUP 18 — UI adjustments: Ctrl+E edit, resizers, view toggle
   Origin: 32e282b4 (two sessions). Covers Ctrl+E/context-menu edit-in-place,
   the sidebar and fhSplit resizers, the three-way view toggle replacing the
   old two-tab-plus-button UI,
   and the Full-on-top/Filtered-on-bottom DOM order with matching resizer
   drag-direction sign. Edit's shortcut was F2 originally — moved to Ctrl+E
   (FEATURE_BACKLOG.md #12, this session, 2026-08-23) when F2 became Rename;
   updated in place here rather than left testing a dead shortcut, see
   GROUP 96 for Rename's own coverage.
   ============================================================ */
group(18);
await withApp(async (w, d, T) => {
  section("18. UI adjustments (Ctrl+E edit, resizers, view toggle, badges)");
  const f = await w.addFile("a.log", makeLog(0, 10), () => {});
  w.render();
  const node = w.createFilterNode(f.id, "text", "message 1");
  T.state.activeId = node.id;
  w.render();

  // Ctrl+E edit-in-place
  T.state.focusRegion = "tree"; // tree shortcuts apply only with tree focus
  fireKeydown(d, w, "e", { ctrlKey: true });
  assert(!d.querySelector("#filterPopup").classList.contains("hidden"), "Ctrl+E opens the filter popup in edit mode");
  assert(d.querySelector("#filterInput").value === "message 1", "Ctrl+E pre-fills the existing value");
  d.querySelector("#filterInput").value = "message 2";
  fireSubmit(d.querySelector("#filterForm"), w);
  assert(node.value === "message 2", "Ctrl+E edit updates the node IN PLACE (not a new child node)");
  assert(T.state.nodes[node.id] === node, "edit does not create a new node id");

  // Context-menu Edit action (mouse equivalent)
  w.render();
  fireContextMenu([...d.querySelectorAll(".tree-row")].find(r => r.classList.contains("active")), w);
  assert([...d.querySelectorAll("#treeContextMenu [data-action]")].some(n => n.dataset.action === "edit"), "context menu offers 'Edit filter…' for a text filter");

  // Unified toolbar: a log file's tabs are Patterns|Filtered|Table|Plot; Table/
  // Plot are present but disabled here (person-requested — this node has no
  // wildcards to tabulate/plot, so they stay in place rather than shifting the
  // row; see Group 158a for the full enabled/disabled coverage).
  const tabEls = [...d.querySelectorAll("#fhTabs .view-tab")];
  const tabs = tabEls.map(b => b.dataset.fhTab);
  assert(tabs.join() === "patterns,filter,table,plot", "view toggle has Patterns/Filtered/Table/Plot, got " + tabs);
  assert(tabEls.find(b => b.dataset.fhTab === "table").disabled && tabEls.find(b => b.dataset.fhTab === "plot").disabled,
    "Table/Plot are disabled (this node has no wildcards)");

  // Resizers: sidebar
  const sidebarEl = d.querySelector("#sidebar");
  const sidebarResizer = d.querySelector("#sidebarResizer");
  sidebarResizer.dispatchEvent(new w.MouseEvent("mousedown", { bubbles: true, clientX: 270 }));
  w.dispatchEvent(new w.MouseEvent("mousemove", { bubbles: true, clientX: 340 }));
  w.dispatchEvent(new w.MouseEvent("mouseup", { bubbles: true }));
  assert(sidebarEl.style.width !== "", "sidebar resizer sets an explicit width, got " + JSON.stringify(sidebarEl.style.width));

});

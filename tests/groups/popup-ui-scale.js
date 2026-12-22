// GROUP popup-ui-scale — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP popup-ui-scale — menus and popups open at the pointer / their button
   at every UI scale
   Origin: 2026-12-22 (review). The UI scale is a root zoom: pointer and
   getBoundingClientRect coordinates are visual px, style lengths layout px.
   Menus wrote the one into the other, so at 150% a context menu opened far
   from the click. The harness stubs every box as 800x400 at 0/0.
   ============================================================ */
group("popup-ui-scale");
await withApp(async (w, d, T) => {
  const f = await w.addFile("a.log", makeLog(0, 12), () => {});
  const a = w.createFilterNode(f.id, "text", "message").id;
  w.render();
  w.innerWidth = 1800;
  w.innerHeight = 1200;
  const px = (id, side) => parseFloat(d.getElementById(id).style[side]);
  const near = (x, y) => Math.abs(x - y) < 0.01;
  const rightClick = (el, x, y) => el.dispatchEvent(new w.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y }));
  const row = () => d.querySelector('.tree-row[data-node-id="' + a + '"]');

  for (const scale of [100, 150]) {
    const z = scale / 100;
    w.applyFontScale(scale);
    section("popup-ui-scale a. " + scale + "%: pointer menus");
    rightClick(row(), 300, 240);
    assert(near(px("treeContextMenu", "left"), 300 / z) && near(px("treeContextMenu", "top"), 240 / z), "tree menu at the click, got " + px("treeContextMenu", "left") + "/" + px("treeContextMenu", "top"));
    w.openContextMenu(new w.MouseEvent("contextmenu", { clientX: 300, clientY: 240 }), f.entries[0]);
    assert(near(px("contextMenu", "left"), 300 / z) && near(px("contextMenu", "top"), 240 / z), "row menu at the click");
    rightClick(row(), 1790, 1190);
    assert(near(px("treeContextMenu", "left"), 1800 / z - 260), "stays inside the right window edge");
    assert(near(px("treeContextMenu", "top"), (1200 - 400) / z - 8), "...and the bottom one, by its real height");
    w.closeTreeContextMenu();
    w.placePopupAt(d.getElementById("textCopyMenu"), 300, 240, 140, 40);
    assert(near(px("textCopyMenu", "left"), 300 / z) && near(px("textCopyMenu", "top"), 240 / z), "placePopupAt at the pointer");

    section("popup-ui-scale b. " + scale + "%: menus under a button");
    w.openHelpMenu();
    assert(near(px("helpMenu", "top"), 400 / z + 6) && near(px("helpMenu", "left"), 800 / z), "help menu under its button, right edges aligned");
    w.closeHelpMenu();
    w.openLibraryMenu();
    assert(near(px("libraryMenu", "top"), 400 / z + 6), "library menu under its button");
    w.closeLibraryMenu();
  }
  w.applyFontScale(100);
});

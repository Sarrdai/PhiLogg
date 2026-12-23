// GROUP dialog-focus — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP dialog-focus — dialogs behave like dialogs
   Origin: 2026-12-22 (keyboard/screen-reader review). One mechanism for every
   modal overlay (role/aria-modal/label, focus in, Tab wrap, focus return,
   hints hidden), Esc closes a popup inside a dialog first, and the controls
   that had no accessible name have one.
   ============================================================ */
group("dialog-focus");

const dfKey = (w, target, key, opts = {}) => target.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts }));
const dfHidden = (d, id) => d.getElementById(id).classList.contains("hidden");

await withApp(async (w, d, T) => {
  section("dialog-focus a. every modal overlay is a labelled modal dialog; the filter popup is not modal");
  const overlays = [...d.querySelectorAll('div[id$="Dialog"]')];
  assert(overlays.length >= 20, "found the dialog overlays, got " + overlays.length);
  const bad = overlays.filter(o => o.getAttribute("role") !== "dialog" || o.getAttribute("aria-modal") !== "true" ||
    !d.getElementById(o.getAttribute("aria-labelledby")));
  assert(bad.length === 0, "all have role=dialog, aria-modal and a title label; missing: " + bad.map(o => o.id).join(", "));
  const popup = d.getElementById("filterPopup");
  assert(popup.getAttribute("role") === "dialog" && popup.getAttribute("aria-label") && !popup.hasAttribute("aria-modal"), "filter popup: labelled dialog, not modal");
});

await withApp(async (w, d, T) => {
  section("dialog-focus b. focus moves in, Tab wraps, focus returns to the opener");
  await w.addFile("a.log", makeLog(0, 20), () => {});
  const opener = d.getElementById("btnSettings");
  for (const open of ["openCsvExportDialog", "openSessionExportDialog", "openExportDialog"]) {
    opener.focus();
    w[open]();
    const dlg = d.getElementById({ openCsvExportDialog: "csvExportDialog", openSessionExportDialog: "sessionExportDialog", openExportDialog: "exportDialog" }[open]);
    await waitFor(() => dlg.contains(d.activeElement));
    assert(dlg.contains(d.activeElement), dlg.id + ": focus moved into the dialog");
    const list = w.focusablesIn(dlg);
    list[list.length - 1].focus();
    dfKey(w, d.activeElement, "Tab");
    assert(d.activeElement === list[0], dlg.id + ": Tab on the last control wraps to the first");
    dfKey(w, d.activeElement, "Tab", { shiftKey: true });
    assert(d.activeElement === list[list.length - 1], dlg.id + ": Shift+Tab on the first wraps to the last");
    opener.focus(); // focus that got outside is pulled back
    dfKey(w, opener, "Tab");
    assert(dlg.contains(d.activeElement), dlg.id + ": Tab from outside goes into the dialog");
    w.closeEscapeOverlays();
    await waitFor(() => d.activeElement === opener);
    assert(d.activeElement === opener, dlg.id + ": focus back on the opener, got " + (d.activeElement.id || d.activeElement.tagName));
  }

  opener.focus();
  w.openCsvExportDialog();
  const dlg = d.getElementById("csvExportDialog");
  await waitFor(() => dlg.contains(d.activeElement));
  w.closeCsvExportDialog();
  d.getElementById("btnOpen").focus(); // the close itself focuses something else
  await waitFor(() => !d.body.classList.contains("modal-open"));
  assert(d.activeElement.id === "btnOpen", "focus the close set on purpose is not stolen");
});

await withApp(async (w, d, T) => {
  section("dialog-focus c. touch: a text field is not focused, the card is");
  await w.addFile("a.log", makeLog(0, 20), () => {});
  w.matchMedia = q => ({ matches: /pointer:\s*coarse/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  const dlg = d.getElementById("settingsDialog");
  w.openSettingsDialog();
  await waitFor(() => dlg.contains(d.activeElement));
  d.activeElement.blur(); // Settings focuses its search on the desktop tier itself
  w.focusIntoDialog(dlg);
  assert(!/^(INPUT|TEXTAREA)$/.test(d.activeElement.tagName), "no text field focused on touch, got " + d.activeElement.tagName + "#" + d.activeElement.id);
});

await withApp(async (w, d, T) => {
  section("dialog-focus d. Esc closes the open side menu first, then the dialog");
  const f = await w.addFile("a.log", makeLog(0, 20), () => {});
  const a = w.createFilterNode(f.id, "text", "message 1");
  const b = w.createFilterNode(f.id, "text", "message 2");
  w.performBulkAction("or", [a.id, b.id]);
  const or = T.state.nodes[T.state.activeId];
  for (const [dlgId, menuId, open, row] of [
    ["linkDialog", "linkSideMenu", () => w.openLinkDialog({ rootId: f.id, start: { nodeId: a.id } }), "#linkDialog [data-side-pick]"],
    ["andOrDialog", "andOrSideMenu", () => w.openAndOrDialog(or.id), "#andOrDialog [data-row-pick]"],
  ]) {
    open();
    fireClick(d.querySelector(row), w);
    assert(!dfHidden(d, menuId), menuId + " open");
    dfKey(w, d.body, "Escape");
    assert(dfHidden(d, menuId) && !dfHidden(d, dlgId), "first Esc closes only " + menuId);
    dfKey(w, d.body, "Escape");
    assert(dfHidden(d, dlgId), "second Esc closes " + dlgId);
  }
  w.openExportDialog();
  fireClick(d.getElementById("exportSaveBtn"), w);
  assert(!dfHidden(d, "exportSaveMenu"), "export Save menu open");
  w.closeEscapeOverlays(); // the Back gesture uses the same list
  assert(dfHidden(d, "exportSaveMenu") && !dfHidden(d, "exportDialog"), "closes only the menu");
  w.closeEscapeOverlays();
  assert(dfHidden(d, "exportDialog"), "then the dialog");
});

await withApp(async (w, d, T) => {
  section("dialog-focus e. first-start hint and nudge are hidden (not dismissed) behind a modal dialog");
  await w.addFile("a.log", makeLog(0, 20), () => {});
  const hint = d.getElementById("whereHint"), nudge = d.getElementById("hoverNudge");
  hint.classList.remove("hidden");
  nudge.classList.remove("hidden");
  const shown = e => w.getComputedStyle(e).display !== "none";
  w.openSettingsDialog();
  await waitFor(() => d.body.classList.contains("modal-open"));
  assert(!shown(hint) && !shown(nudge), "both hidden while Settings is open");
  w.closeSettingsDialog();
  await waitFor(() => !d.body.classList.contains("modal-open"));
  assert(shown(hint) && shown(nudge) && !hint.classList.contains("hidden"), "both back after closing");
  w.openFilterPopup();
  await waitFor(() => w.document.activeElement.id === "filterInput");
  assert(!d.body.classList.contains("modal-open"), "the filter popup is not modal");
});

await withApp(async (w, d, T) => {
  section("dialog-focus f. filter popup returns focus; controls have accessible names");
  const f = await w.addFile("a.log", makeLog(0, 20), () => {});
  const opener = d.getElementById("btnSettings");
  opener.focus();
  w.openFilterPopup();
  await waitFor(() => d.activeElement.id === "filterInput");
  w.closeEscapeOverlays();
  await waitFor(() => d.activeElement === opener);
  assert(d.activeElement === opener, "focus back after the filter popup");
  w.openSessionExportDialog();
  const include = d.querySelector(".session-include");
  assert(include.getAttribute("aria-label") === "Include a.log", "session file checkbox is named");
  for (const id of ["linkUnChip", "linkDtValue", "gapValueInput", "clockStartInput", "formatEditMetaTargetSelect"]) {
    assert(d.getElementById(id).getAttribute("aria-label"), id + " has an aria-label");
  }
});

await withApp(async (w, d, T) => {
  section("dialog-focus g. tree and log keys do not act behind a modal dialog");
  const f = await w.addFile("a.log", makeLog(0, 20), () => {});
  const id = w.createFilterNode(f.id, "text", "message").id;
  T.state.activeId = id;
  T.state.focusRegion = "tree";
  w.openSettingsDialog();
  await waitFor(() => d.getElementById("settingsDialog").contains(d.activeElement));
  const press = target => target.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
  const btn = d.querySelector("#settingsDialog button");
  btn.focus();
  press(btn);
  assert(!!T.state.nodes[id], "Delete on a dialog button keeps the filter");
  w.closeSettingsDialog();
  await waitFor(() => !d.body.classList.contains("modal-open"));
  d.activeElement.blur();
  press(d.body);
  assert(!T.state.nodes[id], "without a dialog Delete removes it");
});

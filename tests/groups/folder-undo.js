// GROUP folder-undo — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP folder-undo — "Stop watching" a folder and closing one file of a
   watched folder are undoable like removing a filter or a plain file: toast
   with Undo, Ctrl+Z/redo, filters/bookmarks/notes and listing links back.
   Automatic closes (auto rules) get no undo step. Data: log simulator.
   Origin: 2026-12-22 (the folder ✕ dropped every filter with no way back).
   ============================================================ */
group("folder-undo");

await withApp(async (w, d, T) => {
  const files = {};
  const dirHandle = name => ({
    kind: "directory", name,
    async *values() {
      for (const [key, text] of Object.entries(files[name])) {
        yield {
          kind: "file", name: key,
          async getFile() {
            const blob = new w.Blob([text]);
            Object.defineProperty(blob, "name", { value: key });
            blob.text = async () => text;
            return blob;
          },
        };
      }
    },
  });
  const toast = () => d.getElementById("copyToast");
  const toastUndo = () => toast().querySelector("button");
  const rec = (folder, name) => folder.files.find(r => r.name === name);

  files.logs = { "a.log": makeLog(0, 6), "b.log": makeLog(10, 6), "shot.png": "PNGDATA" };
  const plain = await w.addFile("plain.log", makeLog(100, 3));
  await w.addWatchedFolder(dirHandle("logs"));
  const folder = T.state.folders[0];
  await w.loadFolderFile(folder, rec(folder, "a.log"));
  await w.loadFolderFile(folder, rec(folder, "b.log"));
  const a = T.state.nodes[rec(folder, "a.log").nodeId], b = T.state.nodes[rec(folder, "b.log").nodeId];
  const filt = w.createFilterNode(a.id, "text", "message");
  const sub = w.createFilterNode(filt.id, "text", "1");
  w.toggleBookmark(a.entries[1].id);
  w.setNoteAndRepaint(b.entries[2].id, "look here");
  await w.loadFolderFile(folder, rec(folder, "shot.png"));
  const viewer = folder.inlineViewers.get("shot.png");
  T.state.inlineViewer = null; T.state.activeId = sub.id; w.render();
  const rootsBefore = T.state.rootIds.join();

  section("folder-undo a. Stop watching: one undo step, toast with Undo");
  const stack = T.undoStack.length;
  fireClick(d.querySelector(".folder-watch-close"), w);
  assert(T.state.folders.length === 0 && T.state.rootIds.join() === plain.id && !T.state.nodes[sub.id], "folder, files and filters are gone");
  assert(T.undoStack.length === stack + 1, "one undo action");
  assert(toast().textContent.includes("Stopped watching logs, 3 files closed") && toastUndo().textContent === "Undo", "toast: " + toast().textContent);

  section("folder-undo b. Undo brings everything back in place");
  fireClick(toastUndo(), w);
  assert(T.state.folders[0] === folder && T.state.rootIds.join() === rootsBefore, "folder and files back at their old positions");
  assert(rec(folder, "a.log").nodeId === a.id && T.state.nodes[a.id].folderId === folder.id, "listing linked to the file again");
  assert(T.state.nodes[sub.id].parentId === filt.id && T.state.nodes[filt.id].parentId === a.id, "filter tree back");
  assert(T.state.bookmarks.has(a.entries[1].id) && T.state.notes.get(b.entries[2].id) === "look here", "bookmark and note back");
  assert(folder.inlineViewers.get("shot.png") === viewer, "the image viewer is back");
  assert(T.state.activeId === sub.id, "the filter selected before is selected again");
  assert(d.querySelector(".folder-watch") !== null, "the folder section renders");

  section("folder-undo c. Redo removes again; Undo of a single-file folder says '1 file closed'");
  w.redo();
  assert(T.state.folders.length === 0 && T.state.rootIds.join() === plain.id, "redo removes the folder again");
  w.undo();
  assert(T.state.folders[0] === folder && T.state.nodes[sub.id], "and undo restores it again");

  section("folder-undo d. Closing one folder file: 'File closed', undo re-links the listing");
  T.state.activeId = a.id; w.render();
  const del = [...d.querySelectorAll('.tree-row button[title^="Close file"]')][0];
  fireClick(del, w);
  assert(!T.state.nodes[a.id] && rec(folder, "a.log").nodeId === null, "closed, still listed");
  assert(toast().textContent.startsWith("File closed"), "toast: " + toast().textContent);
  fireClick(toastUndo(), w);
  assert(rec(folder, "a.log").nodeId === a.id && T.state.nodes[sub.id] && T.state.rootIds.join() === rootsBefore, "file, filters and position back");
  w.redo();
  assert(!T.state.nodes[a.id] && rec(folder, "a.log").nodeId === null, "redo closes it again");

  section("folder-undo e. File opened again before the undo: no duplicate");
  await w.loadFolderFile(folder, rec(folder, "a.log"));
  const reopened = rec(folder, "a.log").nodeId;
  w.undo(); // redo's action
  assert(!T.state.nodes[a.id] && rec(folder, "a.log").nodeId === reopened, "the open copy stays, nothing restored");
  assert(toast().textContent.includes("already open"), "toast says so");
  w.redo();
  assert(T.state.nodes[reopened], "redo of a skipped undo does not close the open copy");
  w.closeFolderFile(reopened);

  section("folder-undo f. Auto rules close files without an undo step");
  folder.settings.patterns = [{ pattern: "*.log", autoCloseKeep: 1, startFilterKeys: [] }];
  rec(folder, "b.log").openedByAuto = true;
  await w.loadFolderFile(folder, rec(folder, "a.log"));
  const before = T.undoStack.length;
  files.logs["c.log"] = makeLog(20, 3);
  await w.rescanFolder(folder);
  assert(rec(folder, "b.log").nodeId === null, "sanity: keep-1 closed b.log");
  assert(T.undoStack.length === before, "no undo step for the automatic close");

  section("folder-undo g. A file whose folder is gone comes back as a plain file; hidden merge source is re-attached");
  folder.settings.patterns = [];
  const src = T.state.nodes[rec(folder, "a.log").nodeId];
  plain.sources = [{ id: src.id, name: src.name }];
  src.mergeOwnerId = plain.id; src.mergeSourceHidden = true;
  w.removeWatchedFolder(folder.id);
  assert(plain.sources.length === 0, "removing the folder detaches the source");
  w.undo();
  assert(plain.sources.length === 1 && plain.sources[0].id === src.id && T.state.nodes[src.id].mergeSourceHidden, "undo re-attaches it");
  delete plain.sources; delete src.mergeOwnerId; delete src.mergeSourceHidden;
  w.deleteFilterNodeWithUndo(src.id);
  const action = T.undoStack[T.undoStack.length - 1];
  T.state.folders = [];
  w.undo();
  assert(action.snapshot.id === src.id && T.state.nodes[src.id] && !T.state.nodes[src.id].folderId, "restored as a plain top-level file");
});

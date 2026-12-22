// GROUP settings-watched-folders — loaded by philogg.regression.test.js
// (tests/README.md → "Group files").

/* ============================================================
   GROUP settings-watched-folders — Settings > Watched Folders: one card per
   folder, the gear on a watched folder opens it expanded, the one editor keeps
   focus and half-typed text while the app re-renders, and "Stop watching"
   behaves like the sidebar's close button. Data: log simulator.
   Origin: 2026-12-22 (person-requested: folder manager belongs in Settings).
   ============================================================ */
group("settings-watched-folders");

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

  section("settings-watched-folders a. Empty state");
  w.openSettingsDialog();
  assert(d.getElementById("settingsFolderEmpty").textContent === w.eval("FOLDER_WATCH_UNSUPPORTED_MSG"), "jsdom has no directory picker: says so");
  assert(d.getElementById("btnSettingsAddFolder").classList.contains("hidden"), "...and offers no '+ Watch folder'");
  w.closeSettingsDialog();

  files.alpha = { "a.log": makeLog(0, 3) };
  files.beta = { "b.log": makeLog(10, 3), "c.log": makeLog(20, 3) };
  await w.addWatchedFolder(dirHandle("alpha"));
  await w.addWatchedFolder(dirHandle("beta"));
  const [alpha, beta] = T.state.folders;
  w.render();

  section("settings-watched-folders b. Gear opens Settings with that folder expanded");
  const gear = [...d.querySelectorAll(".folder-watch-settings")][1];
  assert(gear.title === "Folder settings", "gear title");
  fireClick(gear, w);
  const card = id => d.querySelector('#settingsFolderList [data-folder-id="' + id + '"]');
  const toggle = id => card(id).querySelector(".settings-folder-toggle");
  const editor = d.getElementById("fwEditor");
  assert(!d.getElementById("settingsDialog").classList.contains("hidden"), "Settings open");
  assert(d.querySelector(".settings-nav-item.active").dataset.navTarget === "settingsSectionFolders", "Watched Folders active in the nav");
  assert(toggle(beta.id).getAttribute("aria-expanded") === "true" && card(beta.id).contains(editor), "beta expanded, editor inside");
  assert(toggle(alpha.id).getAttribute("aria-expanded") === "false", "alpha collapsed");
  assert(card(beta.id).querySelector(".settings-folder-status").textContent === "2 files" && card(alpha.id).querySelector(".settings-folder-status").textContent === "1 file", "status hints");
  assert(d.getElementById("settingsFolderCount").textContent === "2", "count");

  const autoOpen = d.querySelector("#fwPatternList .pill-toggle");
  fireClick(autoOpen, w);
  assert(beta.settings.patterns[0].autoOpenNewest === true && autoOpen.getAttribute("aria-checked") === "true", "Auto-open newest is a pill toggle and stores its value");
  fireClick(autoOpen, w);
  assert(beta.settings.patterns[0].autoOpenNewest === false, "...and switches off again");

  section("settings-watched-folders c. A re-render keeps focus and half-typed text");
  const input = d.querySelector("#fwPatternList input[type=text]");
  input.focus();
  input.value = "half-ty";
  files.beta["d.log"] = makeLog(30, 3);
  await w.rescanFolder(beta);
  assert(card(beta.id).querySelector(".settings-folder-status").textContent === "3 files", "the list followed the change");
  assert(d.activeElement === input && input.value === "half-ty" && d.querySelector("#fwPatternList input[type=text]") === input, "same input, focused, text intact");

  section("settings-watched-folders d. Expanding another folder moves the one editor; closing collapses");
  input.value = "*";
  fireClick(toggle(alpha.id), w);
  assert(card(alpha.id).contains(editor) && d.querySelectorAll("#fwEditor").length === 1, "one editor, moved");
  w.closeSettingsDialog();
  w.openSettingsDialog();
  assert(toggle(alpha.id).getAttribute("aria-expanded") === "false" && !card(alpha.id).contains(editor), "collapsed after reopening");

  section("settings-watched-folders e. Search: a folder is one item");
  const field = d.getElementById("settingsSearch");
  field.value = "auto-close beta";
  fireInput(field, w);
  const shown = el => w.settingsShownWithin(el, d.getElementById("settingsDialog").firstElementChild);
  assert(shown(card(beta.id)) && !shown(card(alpha.id)), "only beta");
  w.clearSettingsSearch();

  section("settings-watched-folders f. Removing the expanded folder resets the editor");
  fireClick(toggle(beta.id), w);
  fireClick(card(beta.id).querySelector(".settings-folder-remove"), w);
  assert(T.state.folders.length === 1 && !card(beta.id), "folder gone from state and list");
  assert(w.eval("fwSettingsFolder") === null && d.getElementById("fwEditorHome").contains(editor), "editor parked, nothing expanded");
  fireClick(card(alpha.id).querySelector(".settings-folder-remove"), w);
  assert(d.getElementById("settingsFolderList").children.length === 0 && shown(d.getElementById("settingsFolderEmpty")), "empty state again");
});

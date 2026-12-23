// Filtered view of the ERROR filter with one hit's surroundings unfolded, centred.
show(S.errors, "filter");
const hit = currentViewEntries[Math.floor(currentViewEntries.length / 2)];
toggleSurroundings(hit.id);
scrollToIndex(currentViewEntries.findIndex(e => e.id === hit.id), { center: true });
renderVisibleRows();

// Pressing / on a page with a search box goes to it, as in most code tools.
// Escape clears the box and leaves it. The hint in the box is hidden on touch
// screens (_sass/_tiles.scss).

(function () {
  "use strict";

  var box = document.querySelector(".search-box");
  if (!box) return;

  document.addEventListener("keydown", function (event) {
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest("input, textarea, select, [contenteditable]")) return;
    event.preventDefault();
    box.focus();
    box.select();
  });

  box.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    box.value = "";
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.blur();
  });
})();

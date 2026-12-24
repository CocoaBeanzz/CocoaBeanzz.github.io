// Closing the site map (_includes/site-map.html) the ways people expect a
// menu to close. Opening it is the browser's own <details> behavior.

(function () {
  "use strict";

  var map = document.querySelector(".site-map");
  if (!map) return;

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !map.open) return;
    map.open = false;
    map.querySelector("summary").focus();
  });

  document.addEventListener("click", function (event) {
    if (map.open && !map.contains(event.target)) map.open = false;
  });

  // The Back button can restore a page with the map still open.
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) map.open = false;
  });
})();

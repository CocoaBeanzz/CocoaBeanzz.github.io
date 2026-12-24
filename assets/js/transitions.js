// Limits the page transition (the end of _sass/_base.scss) to moves between
// departments. Every other page load, forward or back, is instant.
//
// Loaded in the head without defer, since the browser asks before the first
// frame of the new page.

(function () {
  "use strict";

  // "/dev/blog/x" -> "dev". The front page is "".
  function department(address) {
    return new URL(address).pathname.split("/")[1];
  }

  function skipWithinDepartment(event) {
    var activation = event.activation || (window.navigation && window.navigation.activation);
    if (!event.viewTransition || !activation || !activation.from || !activation.entry) return;
    if (department(activation.from.url) === department(activation.entry.url)) event.viewTransition.skipTransition();
  }

  window.addEventListener("pageswap", skipWithinDepartment);
  window.addEventListener("pagereveal", skipWithinDepartment);
})();

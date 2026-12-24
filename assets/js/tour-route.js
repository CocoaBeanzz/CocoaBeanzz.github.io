// Moves the signal along a tour's route (drawn by _plugins/tour_route.rb) as
// its dates scroll past. The route lights up as far as the row being read,
// and pointing at a row sends the signal to that city.

(function () {
  "use strict";

  var SVG = "http://www.w3.org/2000/svg";
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.querySelectorAll("[data-tour-route]").forEach(function (map) {
    var tour = map.closest(".tour");
    var rows = Array.prototype.slice.call(tour.querySelectorAll(".show-row"));
    var nodes = Array.prototype.slice.call(map.querySelectorAll("circle"));
    var legs = Array.prototype.slice.call(map.querySelectorAll(".tour-route-legs path"));
    var lengths = legs.map(function (leg) { return leg.getTotalLength(); });
    var mapWidth = map.viewBox.baseVal.width;

    var signal = document.createElementNS(SVG, "circle");
    signal.setAttribute("class", "tour-route-signal");
    signal.setAttribute("r", "5");
    var label = document.createElementNS(SVG, "text");
    label.setAttribute("class", "tour-route-label");
    var place = document.createElementNS(SVG, "text"); // coordinates, under the city
    place.setAttribute("class", "tour-route-place");
    var cross = document.createElementNS(SVG, "path"); // through the signal, edge to edge
    cross.setAttribute("class", "tour-route-cross");
    map.appendChild(cross);
    map.appendChild(place);
    map.appendChild(signal);
    map.appendChild(label);

    var at = 0;          // where the signal is, in stops. 2.5 is halfway from the third to the fourth.
    var goal = 0;
    var pointed = null;  // the stop being pointed at, which beats the scroll
    var running = false;

    function draw() {
      var leg = Math.min(legs.length - 1, Math.floor(at));
      var spot = legs[leg].getPointAtLength(lengths[leg] * (at - leg));
      signal.setAttribute("cx", spot.x);
      signal.setAttribute("cy", spot.y);
      legs.forEach(function (path, index) {
        var share = Math.max(0, Math.min(1, at - index)); // how much of this leg is behind the signal
        path.style.strokeDasharray = lengths[index];
        path.style.strokeDashoffset = lengths[index] * (1 - share);
      });
      var nearest = Math.round(at);
      nodes.forEach(function (node, index) { node.classList.toggle("is-passed", index <= at + 0.01); });

      var arrived = Math.abs(at - goal) < 0.05;
      label.textContent = arrived ? nodes[nearest].getAttribute("data-city") : "";
      var toLeft = spot.x > mapWidth * 0.6; // keeps the name inside the map
      label.setAttribute("text-anchor", toLeft ? "end" : "start");
      label.setAttribute("x", spot.x + (toLeft ? -10 : 10));
      label.setAttribute("y", spot.y + 4);
      place.textContent = arrived ? nodes[nearest].getAttribute("data-place") : "";
      place.setAttribute("text-anchor", toLeft ? "end" : "start");
      place.setAttribute("x", spot.x + (toLeft ? -10 : 10));
      place.setAttribute("y", spot.y + 13);
      cross.setAttribute("d", "M" + spot.x + " 0V" + map.dataset.height + "M0 " + spot.y + "H" + mapWidth);
    }

    function frame() {
      // Covers a tenth of what is left per frame, and never crawls.
      var left = goal - at;
      var move = Math.sign(left) * Math.min(Math.abs(left), Math.max(0.02, Math.abs(left) * 0.1));
      at += move;
      draw();
      running = at !== goal;
      if (running) window.requestAnimationFrame(frame);
    }

    function go(stop) {
      if (stop === goal) return;
      goal = stop;
      if (still) { at = goal; draw(); return; }
      if (!running) {
        running = true;
        window.requestAnimationFrame(frame);
      }
    }

    // The last stop whose row has reached the reading line.
    function followScroll() {
      if (pointed !== null) return;
      var line = window.innerHeight * 0.45;
      var reached = 0;
      nodes.forEach(function (node, index) {
        var row = rows[node.getAttribute("data-row")]; // none for a stop past the end of a shortened list
        if (row && row.getBoundingClientRect().top < line) reached = index;
      });
      go(reached);
    }

    nodes.forEach(function (node, index) {
      var row = rows[node.getAttribute("data-row")];
      if (!row) return;
      function point() { pointed = index; go(index); }
      row.addEventListener("pointerenter", point);
      row.addEventListener("focus", point);
      function away() { pointed = null; followScroll(); }
      row.addEventListener("pointerleave", away);
      row.addEventListener("blur", away);
    });

    // The unlit route stays visible under the lit part.
    var under = map.querySelector(".tour-route-legs").cloneNode(true);
    under.setAttribute("class", "tour-route-under");
    map.insertBefore(under, map.firstChild);

    window.addEventListener("scroll", followScroll, { passive: true });
    draw();
    followScroll();
  });
})();

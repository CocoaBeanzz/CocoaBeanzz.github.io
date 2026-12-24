// The project timeline on an About page (_includes/about/timeline.html), drawn
// over its list like the arrangement view of an audio editor: years along the
// top, one bar per role for as long as it lasted, and overlapping work on rows
// of its own. Pressing a bar opens its role in the list underneath.
//
// Everything is read from the list, which is complete without this script.

(function () {
  "use strict";

  var NAME_GAP = 14;     // px kept free between two names on a row
  var NAME_ROOM = 8;    // px between a name and the next year line it may touch
  var MIN_YEAR = 128;   // px per year at least. Narrower windows scroll sideways.

  // "09/2026", "2026" or "Present", as months since year 0. A year alone means
  // its first month as a start, and its last as an end.
  function month(text, isEnd) {
    if (/present/i.test(text)) {
      var today = new Date();
      return today.getFullYear() * 12 + today.getMonth() + 1;
    }
    var parts = text.split("/").map(Number);
    if (parts.length === 1) return parts[0] * 12 + (isEnd ? 12 : 0);
    return parts[1] * 12 + parts[0] - (isEnd ? 0 : 1);
  }

  // Composer, sound designer: music. Developer, programmer, engineer: code.
  function kindOf(role) {
    var music = /compos|sound|audio lead/i.test(role);
    var code = /develop|program|engineer/i.test(role);
    return music && code ? "both" : code ? "code" : "music";
  }

  function draw(list) {
    var roles = Array.prototype.map.call(list.querySelectorAll(".role"), function (entry) {
      return {
        entry: entry,
        name: entry.querySelector(".role-project").textContent.trim(),
        kind: kindOf(entry.querySelector(".role-title").textContent),
        from: month(entry.dataset.from, false),
        to: month(entry.dataset.to, true)
      };
    });
    if (!roles.length) return;

    var first = Math.floor(Math.min.apply(null, roles.map(function (role) { return role.from; })) / 12);
    var last = Math.ceil(Math.max.apply(null, roles.map(function (role) { return role.to; })) / 12);

    var view = document.createElement("div");
    view.className = "arrangement";
    var sheet = document.createElement("div");
    sheet.className = "arrangement-sheet";
    view.appendChild(sheet);
    for (var year = first; year < last; year += 1) {
      var line = document.createElement("span");
      line.className = "arrangement-year";
      line.textContent = year;
      sheet.appendChild(line);
    }
    roles.forEach(function (role) {
      role.bar = document.createElement("button");
      role.bar.type = "button";
      role.bar.className = "arrangement-bar is-" + role.kind;
      role.bar.innerHTML = "<span></span><i></i>";
      role.bar.firstChild.textContent = role.name;
      role.bar.addEventListener("click", function () {
        roles.forEach(function (other) { other.entry.open = other === role; });
        role.entry.scrollIntoView({ block: "nearest" });
      });
      role.entry.addEventListener("toggle", function () { role.bar.classList.toggle("is-open", role.entry.open); });
      role.bar.classList.toggle("is-open", role.entry.open);
      sheet.appendChild(role.bar);
    });
    list.parentNode.insertBefore(view, list);

    // Oldest first, each on the highest row where its name and bar both fit.
    function place() {
      var years = last - first;
      var width = Math.max(view.clientWidth, years * MIN_YEAR);
      var perMonth = width / years / 12;
      sheet.style.setProperty("--month", perMonth + "px"); // for the marks along its foot (_sass/_detail.scss)
      var rowEnds = [];
      sheet.style.width = width + "px";
      Array.prototype.forEach.call(sheet.querySelectorAll(".arrangement-year"), function (line, index) {
        line.style.left = index * 12 * perMonth + "px";
      });
      roles.slice().sort(function (a, b) { return a.from - b.from; }).forEach(function (role) {
        var start = (role.from - first * 12) * perMonth;
        var length = Math.max(6, (role.to - role.from) * perMonth);
        role.bar.lastChild.style.width = length + "px";
        var wide = Math.max(length, role.bar.firstChild.offsetWidth + NAME_ROOM);
        var row = 0;
        while (rowEnds[row] > start) row += 1;
        // A name near the right edge hangs to the left of its bar's end.
        var over = start + wide - width;
        role.bar.style.left = start + "px";
        role.bar.style.setProperty("--shift", (over > 0 ? -over : 0) + "px");
        if (over > 0) while (rowEnds[row] > start - over) row += 1;
        role.bar.style.setProperty("--row", row);
        rowEnds[row] = start + wide + NAME_GAP;
      });
      sheet.style.setProperty("--rows", rowEnds.length);
    }

    place();
    window.addEventListener("resize", place);
    if (document.fonts) document.fonts.ready.then(place); // names get their real width
    view.scrollLeft = view.scrollWidth; // newest work is at the right
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-arrangement]"), draw);
})();

// Search, filter chips and sorting for a grid of tiles: posts, projects and
// releases. One script for all of them.
//
//   .filter-bar[data-listing="<id of the grid>"][data-noun="post"]
//     .search-box
//     [data-listing-toggle]   opens the panel named by its aria-controls
//     [data-listing-clear]
//     [data-facet="tags"][data-match="any|all"]   a group of checkbox chips
//     [data-sort="newest|oldest"]           optional
//     .filter-summary
//   #grid > .listing-item[data-search][data-tags]...
//
// Every facet is compared with the attribute of the same name on the items,
// a list joined with "|". To add a facet, add the attribute to the items and
// include elements/filter-group.html. Nothing changes here.
//
// The choices are kept in the address (?q=choir&tags=synth&sort=oldest), so
// Back returns to the same list and a filtered list can be sent to someone.

(function () {
  "use strict";

  var bar = document.querySelector(".filter-bar[data-listing]");
  var grid = bar && document.getElementById(bar.dataset.listing);
  if (!grid) return;

  var searchBox = bar.querySelector(".search-box");
  var clearButton = bar.querySelector("[data-listing-clear]");
  var toggleButton = bar.querySelector("[data-listing-toggle]");
  var panel = document.getElementById(toggleButton.getAttribute("aria-controls"));
  var summary = bar.querySelector(".filter-summary");
  var sortButtons = toArray(bar.querySelectorAll("[data-sort]"));

  function toArray(list) { return Array.prototype.slice.call(list); }

  // "Sogni d'oro" is found by "doro", and "poeravá" by "poerava".
  function plain(text) {
    return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'\u2019]/g, "");
  }

  var items = toArray(grid.querySelectorAll(".listing-item")).map(function (element, position) {
    var heading = element.querySelector(".tile-title");
    return {
      element: element,
      position: position,     // newest first, as the page was built
      search: plain(element.dataset.search || ""),
      labels: {},             // facet name: list of labels, filled in below
      title: heading.querySelector("span") || heading,
      titleText: heading.textContent
    };
  });

  var facets = toArray(bar.querySelectorAll("[data-facet]")).map(function (group) {
    var name = group.dataset.facet;
    items.forEach(function (item) {
      item.labels[name] = (item.element.dataset[name] || "").split("|").filter(Boolean);
    });
    var chips = toArray(group.querySelectorAll("input")).map(function (input) {
      return { input: input, label: input.parentElement, count: input.parentElement.querySelector("small") };
    });
    // A label that every tile carries cannot narrow anything down.
    chips = chips.filter(function (chip) {
      var useful = items.some(function (item) { return item.labels[name].indexOf(chip.input.value) < 0; });
      if (!useful) chip.label.remove();
      return useful;
    });
    if (chips.length < 2) group.hidden = true;
    return { name: name, all: group.dataset.match === "all", chips: chips };
  });
  if (!panel.querySelector(".filter-options label")) toggleButton.hidden = true;

  // ---------------------------------------------------------------------------
  // What matches
  // ---------------------------------------------------------------------------

  function checkedValues(facet) {
    return facet.chips.filter(function (chip) { return chip.input.checked; })
                      .map(function (chip) { return chip.input.value; });
  }

  function carries(item, facet, values) {
    if (!values.length) return true;
    var found = function (value) { return item.labels[facet.name].indexOf(value) >= 0; };
    return facet.all ? values.every(found) : values.some(found);
  }

  // Every word has to appear, in any order.
  function words() { return plain(searchBox.value).split(/\s+/).filter(Boolean); }

  function matching(terms, chosen) {
    return items.filter(function (item) {
      return terms.every(function (term) { return item.search.indexOf(term) >= 0; }) &&
             facets.every(function (facet, f) { return carries(item, facet, chosen[f]); });
    });
  }

  // The number on a chip is how many tiles are left if it is pressed now.
  function countChips(terms, chosen) {
    facets.forEach(function (facet, f) {
      facet.chips.forEach(function (chip) {
        var tryout = chosen.slice();
        tryout[f] = facet.all ? chosen[f].concat(chip.input.value) : [chip.input.value];
        var count = matching(terms, tryout).length;
        chip.count.textContent = count;
        chip.label.classList.toggle("is-empty", !count && !chip.input.checked);
      });
    });
  }

  // Lights up the searched letters in a title. Titles are plain text.
  function markTitle(item, terms) {
    var text = item.titleText, lower = text.toLowerCase(), marked = [];
    terms.forEach(function (term) {
      for (var at = lower.indexOf(term); at >= 0; at = lower.indexOf(term, at + term.length)) {
        for (var k = at; k < at + term.length; k += 1) marked[k] = true;
      }
    });
    item.title.textContent = "";
    for (var start = 0, end; start < text.length; start = end) {
      for (end = start + 1; end < text.length && !marked[end] === !marked[start];) end += 1;
      var piece = document.createTextNode(text.slice(start, end));
      if (marked[start]) {
        var mark = document.createElement("mark");
        mark.appendChild(piece);
        piece = mark;
      }
      item.title.appendChild(piece);
    }
  }

  // ---------------------------------------------------------------------------
  // Sorting
  // ---------------------------------------------------------------------------

  function sortName() {
    var pressed = sortButtons.filter(function (button) { return button.getAttribute("aria-pressed") === "true"; })[0];
    return pressed ? pressed.dataset.sort : "newest";
  }

  function pressSort(name) {
    sortButtons.forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.sort === name));
    });
  }

  var ORDERS = {
    newest: function (a, b) { return a.position - b.position; },
    oldest: function (a, b) { return b.position - a.position; }
  };

  // ---------------------------------------------------------------------------
  // Showing it
  // ---------------------------------------------------------------------------

  function writeAddress(chosen, sort) {
    var parameters = new URLSearchParams();
    if (searchBox.value.trim()) parameters.set("q", searchBox.value.trim());
    facets.forEach(function (facet, f) {
      if (chosen[f].length) parameters.set(facet.name, chosen[f].join("|"));
    });
    if (sort !== "newest") parameters.set("sort", sort);
    var query = parameters.toString();
    history.replaceState(history.state, "", location.pathname + (query ? "?" + query : "") + location.hash);
  }

  function readAddress() {
    var parameters = new URLSearchParams(location.search);
    searchBox.value = parameters.get("q") || "";
    facets.forEach(function (facet) {
      var values = (parameters.get(facet.name) || "").split("|");
      facet.chips.forEach(function (chip) { chip.input.checked = values.indexOf(chip.input.value) >= 0; });
      // Open the panel when something in it is switched on.
      if (checkedValues(facet).length && panel.contains(facet.chips[0].label)) openPanel(true);
    });
    var sort = parameters.get("sort");
    if (ORDERS[sort] && sortButtons.length) pressSort(sort);
  }

  function openPanel(open) {
    panel.hidden = !open;
    toggleButton.setAttribute("aria-expanded", String(open));
  }

  var shownSort = "newest"; // the order the page was built in

  function show() {
    var terms = words(), chosen = facets.map(checkedValues), sort = sortName();
    var found = matching(terms, chosen);
    var narrowed = terms.length > 0 || chosen.some(function (values) { return values.length; });
    items.forEach(function (item) {
      item.element.hidden = found.indexOf(item) < 0;
      markTitle(item, terms);
    });
    // Moved in the document too, not only on screen, so Tab follows the order.
    if (sort !== shownSort) {
      items.slice().sort(ORDERS[sort]).forEach(function (item) { grid.appendChild(item.element); });
      shownSort = sort;
    }
    grid.classList.toggle("is-narrowed", narrowed);

    // The first shown item of every year carries it (the blog, blog/index.html).
    var lastYear = "";
    toArray(grid.querySelectorAll(".listing-item:not([hidden]) > .entry-year")).forEach(function (year) {
      year.parentElement.classList.toggle("starts-year", year.textContent !== lastYear);
      lastYear = year.textContent;
    });

    countChips(terms, chosen);
    clearButton.hidden = !narrowed;
    var noun = bar.dataset.noun + (items.length === 1 ? "" : "s");
    summary.textContent = !narrowed ? items.length + " " + noun
                        : found.length ? found.length + " of " + items.length + " " + noun
                        : "No " + noun + " match.";
    writeAddress(chosen, sort);
  }

  searchBox.addEventListener("input", function () { show(); });
  bar.addEventListener("change", function (event) {
    if (event.target.type === "checkbox") show();
  });
  toggleButton.addEventListener("click", function () { openPanel(panel.hidden); });
  clearButton.addEventListener("click", function () {
    searchBox.value = "";
    facets.forEach(function (facet) {
      facet.chips.forEach(function (chip) { chip.input.checked = false; });
    });
    show();
    searchBox.focus();
  });
  sortButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      pressSort(button.dataset.sort);
      show();
    });
  });

  readAddress();
  show();
})();

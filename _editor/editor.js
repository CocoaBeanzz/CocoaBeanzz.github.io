// Editing an article on its own page. Added to every post and project page by
// server.rb, never to the public site.
//
// With "Edit" on, a tap on any part of the article opens its Markdown in a
// panel at the foot of the screen. The page shows the change while you type.
// Save writes it to the file.
//
// The server marks where each block of the file starts with a comment in the
// page: <!--e0-->, <!--e1-->, ... and <!--eend--> after the last.

(function () {
  "use strict";

  // The buttons over the text, for signs that are far away on a phone
  // keyboard. `before` and `after` go around the selected words. With `line`,
  // `before` goes to the start of the line instead.
  var SHORTCUTS = [
    { label: "Bold", before: "**", after: "**" },
    { label: "Italic", before: "*", after: "*" },
    { label: "Link", before: "[", after: "](https://)" },
    { label: "Heading", before: "## ", line: true },
    { label: "List", before: "- ", line: true },
    { label: "Code", before: "`", after: "`" }
  ];
  // Photos are made this small before they are sent, in px along the longer
  // side. Doing so also drops the place and camera a phone writes into them.
  var PICTURE_SIZE = 2560;
  var PICTURE_QUALITY = 0.85; // 0 to 1, for JPEG

  var PREVIEW_DELAY = 350; // ms without typing before the page is updated

  var article = JSON.parse(document.getElementById("write-article").textContent);
  var DRAFT = "write-draft:" + article.path; // unsaved text, kept in the browser
  var MODE = "write-mode";                   // whether Edit is on, for this tab

  var page = document.querySelector("article.prose");
  var untouched = page.innerHTML; // to go back to on Cancel
  var open = null;                // { part, original } of what is in the panel
  var timer = null;
  var pictureProblem = ""; // stays in view until the next typing
  var asked = 0;                  // number of the latest preview asked for

  // ---- The bar and the panel ----------------------------------------------

  function make(tag, className, text) {
    var element = document.createElement(tag);
    element.className = className || "";
    if (text) element.textContent = text;
    if (tag === "button") element.type = "button";
    return element;
  }

  function button(parent, text, action, className) {
    var element = make("button", className, text);
    element.addEventListener("click", action);
    parent.appendChild(element);
    return element;
  }

  var bar = make("div", "write-bar");
  var toArticles = make("a", "", "Articles");
  toArticles.href = "/write/";
  bar.appendChild(toArticles);
  button(bar, "Details", function () { openPanel("front", article.front); });
  button(bar, "Source", function () { openPanel("all", article.all); });
  var modeButton = button(bar, "Edit", function () { setMode(!editing()); }, "write-mode");

  var panel = make("div", "write-panel");
  panel.hidden = true;
  var tools = make("div", "write-tools");
  button(tools, "Picture", function () { picker.click(); }, "write-picture");
  SHORTCUTS.forEach(function (shortcut) {
    var element = button(tools, shortcut.label, function () { insert(shortcut); });
    // Keeps the cursor in the text and the keyboard up.
    element.addEventListener("pointerdown", function (event) { event.preventDefault(); });
  });
  var picker = make("input");
  picker.type = "file";
  picker.accept = "image/*";
  picker.multiple = true;
  picker.hidden = true;
  picker.addEventListener("change", function () {
    addPictures(Array.prototype.slice.call(picker.files));
    picker.value = ""; // so the same picture can be picked again
  });
  var versionList = make("select", "write-versions");
  versionList.setAttribute("aria-label", "Earlier versions");
  versionList.addEventListener("change", function () {
    if (versionList.value !== "") setText(versions[versionList.value].text);
  });
  var text = make("textarea");
  text.setAttribute("aria-label", "Markdown");
  text.addEventListener("input", changed);
  var message = make("p", "write-message");
  message.setAttribute("role", "status");
  var actions = make("div", "write-actions");
  var cancelButton = button(actions, "Cancel", cancel);
  var saveButton = button(actions, "Save", save, "write-save");
  [tools, picker, versionList, text, message, actions].forEach(function (part) { panel.appendChild(part); });

  document.body.appendChild(bar);
  document.body.appendChild(panel);

  // A phone's keyboard covers the foot of the page without resizing it. The
  // visual viewport is the part that is left.
  function keepAboveKeyboard() {
    var view = window.visualViewport;
    var covered = Math.max(0, window.innerHeight - view.height - view.offsetTop);
    panel.style.bottom = covered + "px";
    panel.style.setProperty("--view", view.height + "px");
  }
  window.visualViewport.addEventListener("resize", function () { keepAboveKeyboard(); showSelected(); });
  window.visualViewport.addEventListener("scroll", keepAboveKeyboard);
  keepAboveKeyboard();

  // ---- Which block is where -----------------------------------------------

  // { "0": comment, "1": comment, ..., "end": comment } inside `root`.
  function markersIn(root) {
    var found = {};
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
    while (walker.nextNode()) {
      var match = /^e(\d+|end)$/.exec(walker.currentNode.data);
      if (match) found[match[1]] = walker.currentNode;
    }
    return found;
  }

  // "front" for the header, a number for a block, null past the article's end.
  function partAt(element) {
    var markers = markersIn(page);
    var last = "front";
    Object.keys(markers).forEach(function (name) { // numbers in order, then "end"
      if (markers[name].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) last = name;
    });
    if (last === "end") return null;
    return last === "front" ? last : Number(last);
  }

  // What stands between block `index` and the next one, or null when the two
  // don't have the same parent, as in some hand-written HTML.
  function nodesOf(root, index) {
    var markers = markersIn(root);
    var from = markers[index];
    var to = markers[index + 1] || markers.end;
    if (!from || (to && to.parentNode !== from.parentNode)) return null;
    var nodes = [];
    for (var node = from.nextSibling; node && node !== to; node = node.nextSibling) nodes.push(node);
    return { after: from, nodes: nodes };
  }

  function markSelected() {
    page.querySelectorAll(".write-selected").forEach(function (element) { element.classList.remove("write-selected"); });
    if (!open || typeof open.part !== "number") return;
    var block = nodesOf(page, open.part);
    if (!block) return;
    block.nodes.forEach(function (node) {
      if (node.nodeType === Node.ELEMENT_NODE) node.classList.add("write-selected");
    });
  }

  // Brings the block into the space over the panel. One that is taller shows
  // its end, which is where you usually type.
  function showSelected() {
    var selected = page.querySelectorAll(".write-selected");
    if (!open || !selected.length) return;
    var top = selected[0].getBoundingClientRect().top;
    var bottom = selected[selected.length - 1].getBoundingClientRect().bottom;
    var ceiling = 80; // px, the navbar and some air
    var floor = panel.getBoundingClientRect().top - 16;
    if (bottom > floor) window.scrollBy(0, bottom - floor);
    else if (top < ceiling) window.scrollBy(0, Math.max(top - ceiling, bottom - floor));
  }

  // ---- Edit on and off ----------------------------------------------------

  function editing() {
    return document.body.classList.contains("write-on");
  }

  function setMode(on) {
    document.body.classList.toggle("write-on", on);
    modeButton.setAttribute("aria-pressed", String(on));
    sessionStorage.setItem(MODE, on ? "on" : "");
  }

  // Ahead of the page's own handlers, so links and galleries don't open too.
  page.addEventListener("click", function (event) {
    if (!editing()) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.target === page) return; // the space between blocks
    var part = partAt(event.target);
    if (part === null || (open && open.part === part)) return;
    if (open && !leave()) return;
    openPanel(part, part === "front" ? article.front : article.blocks[part]);
  }, true);

  // ---- The panel ----------------------------------------------------------

  function openPanel(part, original, draft) {
    if (open && !leave()) return;
    open = { part: part, original: original };
    text.value = draft === undefined ? original : draft;
    panel.hidden = false;
    document.body.classList.add("write-open");
    panel.classList.toggle("is-tall", part === "all");
    tools.classList.toggle("is-details", part === "front"); // only Picture, for the cover
    versionList.hidden = true;
    if (part === "all") loadVersions();
    say(draft === undefined ? "" : "Your unsaved text from last time.");
    markSelected();
    text.focus({ preventScroll: true });
    text.scrollTop = 0;
    text.setSelectionRange(part === "all" ? 0 : text.value.length, part === "all" ? 0 : text.value.length);
    if (draft !== undefined) preview();
    showSelected();
  }

  function closePanel() {
    pictureProblem = "";
    clearTimeout(timer);
    asked += 1; // an answer still on its way is out of date
    localStorage.removeItem(DRAFT);
    open = null;
    panel.hidden = true;
    document.body.classList.remove("write-open");
    markSelected();
  }

  // False if the writer wants to stay with unsaved text.
  function leave() {
    if (text.value !== open.original) {
      if (!window.confirm("Discard this change?")) return false;
      page.innerHTML = untouched;
      drawExtras(page);
    }
    closePanel();
    return true;
  }

  function cancel() {
    leave();
  }

  function setText(value) {
    text.value = value;
    changed();
  }

  function insert(shortcut) {
    var start = text.selectionStart;
    var end = text.selectionEnd;
    var words = text.value.slice(start, end);
    if (shortcut.line) {
      start = end = text.value.lastIndexOf("\n", start - 1) + 1;
      words = "";
    }
    // Typed, not assigned, so the keyboard's undo still works.
    text.focus();
    text.setSelectionRange(start, end);
    document.execCommand("insertText", false, shortcut.before + words + (shortcut.after || ""));
    if (!shortcut.line) {
      var cursor = start + shortcut.before.length;
      text.setSelectionRange(cursor, cursor + words.length);
    }
  }

  // ---- Pictures -----------------------------------------------------------

  // Sends them one after the other and writes them into the text: as the
  // cover in Details, elsewhere at the cursor. Pictures on consecutive lines
  // stand side by side on the page.
  function addPictures(files) {
    var place = open;
    var addresses = [];
    if (!files.length || !place) return;
    if (place.part === "front") files = files.slice(0, 1); // there is one cover
    saveButton.disabled = cancelButton.disabled = true;

    files.reduce(function (previous, file, index) {
      return previous.then(function () {
        say("Adding picture " + (index + 1) + " of " + files.length);
        return withoutDetails(file);
      }).then(function (picture) {
        var address = "/write/picture?path=" + encodeURIComponent(article.path) + "&name=" + encodeURIComponent(file.name);
        return post(address, picture, picture.type);
      }).then(function (answer) { addresses.push(answer.address); });
    }, Promise.resolve()).then(function () { say(""); }, function (problem) {
      return problem;
    }).then(function (problem) {
      saveButton.disabled = cancelButton.disabled = false;
      if (addresses.length) { // also when a later one failed
        if (place.part === "front") setCover(addresses[0]);
        else insertPictures(addresses);
      }
      if (problem) {
        pictureProblem = problem.message;
        say(pictureProblem, true);
      }
    });
  }

  // Redrawn at most PICTURE_SIZE large, upright and with nothing but the
  // picture in it. PNGs stay PNGs, since screenshots blur as JPEG. GIFs are
  // sent as they are: redrawing would stop them moving.
  function withoutDetails(file) {
    if (file.type === "image/gif") return Promise.resolve(file);
    var kind = file.type === "image/png" ? "image/png" : "image/jpeg";
    return createImageBitmap(file).then(function (bitmap) {
      var scale = Math.min(1, PICTURE_SIZE / Math.max(bitmap.width, bitmap.height));
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      var context = canvas.getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      return new Promise(function (resolve) { canvas.toBlob(resolve, kind, PICTURE_QUALITY); });
    }, function () {
      throw new Error("This phone's browser can't open " + file.name + ".");
    });
  }

  // On lines of their own, with the cursor where the first one's description
  // goes.
  function insertPictures(addresses) {
    var before = text.value.slice(0, text.selectionStart);
    var after = text.value.slice(text.selectionEnd);
    var lead = before.trim() ? "\n\n".slice(Math.min(2, /\n*$/.exec(before)[0].length)) : "";
    var trail = after.trim() ? "\n\n".slice(Math.min(2, /^\n*/.exec(after)[0].length)) : "";
    var start = text.selectionStart + lead.length + 2; // after "!["
    text.focus();
    document.execCommand("insertText", false, lead + addresses.map(function (address) {
      return "![](" + address + ")";
    }).join("\n") + trail);
    text.setSelectionRange(start, start);
  }

  function setCover(address) {
    var line = "image: " + address;
    setText(/^image:.*$/m.test(text.value) ? text.value.replace(/^image:.*$/m, function () { return line; }) : text.value + "\n" + line);
  }

  function say(words, isProblem) {
    message.textContent = words;
    message.classList.toggle("is-problem", Boolean(isProblem));
  }

  // ---- Typing, saving -----------------------------------------------------

  function changed() {
    localStorage.setItem(DRAFT, JSON.stringify({ part: open.part, original: open.original, text: text.value }));
    pictureProblem = "";
    say("");
    clearTimeout(timer);
    timer = setTimeout(preview, PREVIEW_DELAY);
  }

  function send(address, content) {
    return post(address, JSON.stringify(content), "application/json");
  }

  function post(address, body, type) {
    return fetch(address, {
      method: "POST",
      headers: { "Content-Type": type, "X-Write": "1" },
      body: body
    }).then(
      function (response) {
        return response.json().catch(function () { throw new Error("The PC couldn't answer that."); });
      },
      function () { throw new Error("The PC can't be reached. Your text is kept on this device."); }
    ).then(function (answer) {
      if (answer.problem) throw new Error(answer.problem);
      return answer;
    });
  }

  function preview() {
    var number = asked += 1;
    send("/write/preview", { path: article.path, part: open.part, text: text.value }).then(function (answer) {
      if (number !== asked) return; // typed on since
      say(pictureProblem, true);
      showArticle(answer.article);
    }).catch(function (problem) {
      if (number === asked) say(problem.message, true);
    });
  }

  // Puts the new version of the open block in place of the old one. The rest
  // of the page stays, with its players and galleries running.
  function showArticle(html) {
    var fresh = new DOMParser().parseFromString(html, "text/html").querySelector("article.prose");
    var block = typeof open.part === "number";
    var before = block && nodesOf(page, open.part);
    var after = block && nodesOf(fresh, open.part);
    if (before && after) {
      before.nodes.forEach(function (node) { node.remove(); });
      before.after.after.apply(before.after, after.nodes);
      after.nodes.forEach(function (node) { if (node.nodeType === Node.ELEMENT_NODE) drawExtras(node); });
    } else {
      page.innerHTML = fresh.innerHTML;
      drawExtras(page);
    }
    markSelected();
    showSelected();
  }

  // Code colors and equations, which the page's scripts add after loading.
  function drawExtras(root) {
    if (window.hljs) {
      root.querySelectorAll("pre code:not(.hljs)").forEach(function (code) { window.hljs.highlightElement(code); });
    }
    if (window.renderMathInElement) window.renderMathInElement(root);
  }

  function save() {
    clearTimeout(timer);
    asked += 1;
    saveButton.disabled = cancelButton.disabled = true;
    say("Saving");
    send("/write/save", { path: article.path, part: open.part, original: open.original, text: text.value }).then(function () {
      localStorage.removeItem(DRAFT);
      location.reload(); // stays at the same place, with everything running again
    }).catch(function (problem) {
      saveButton.disabled = cancelButton.disabled = false;
      say(problem.message, true);
    });
  }

  // ---- Earlier versions, in Source ----------------------------------------

  var versions = [];

  function loadVersions() {
    fetch("/write/versions?path=" + encodeURIComponent(article.path)).then(function (response) {
      return response.json();
    }).then(function (list) {
      versions = list;
      versionList.textContent = "";
      versionList.appendChild(new Option("Earlier versions", ""));
      list.forEach(function (version, index) {
        // "2026-12-26 14.03.22.123" was written for a file name.
        versionList.appendChild(new Option("Before " + version.saved.slice(0, 16).replace(".", ":"), index));
      });
      versionList.hidden = !list.length || !open || open.part !== "all";
    }).catch(function () {}); // the list only stays away
  }

  // ---- Start --------------------------------------------------------------

  setMode(sessionStorage.getItem(MODE) === "on");

  // Text that was never saved: the connection dropped, or the phone closed
  // the tab. The block is found again by the text it had.
  var draft = JSON.parse(localStorage.getItem(DRAFT) || "null");
  if (draft) {
    var part = draft.part;
    if (typeof part === "number" && article.blocks[part] !== draft.original) {
      var moved = article.blocks.indexOf(draft.original);
      if (moved !== -1) part = moved;
    }
    if (part === "front" || part === "all" || part < article.blocks.length) {
      setMode(true);
      openPanel(part, draft.original, draft.text);
    }
  }
})();

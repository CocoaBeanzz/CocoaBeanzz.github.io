// Contents for a code file shown by _includes/elements/file-viewer.html: one
// link per C++ function defined in it, in the file's order. It is the same bar
// as the contents of a post (assets/js/contents.js), so it sticks under the
// navbar and turns into the side rail on wide screens.
//
// Called by the viewer once the file has loaded.

window.kaudCodeIndex = function (code) {
  "use strict";

  var pre = code.parentNode;
  var lines = code.textContent.replace(/\n$/, "").split("\n");
  var style = getComputedStyle(code);
  var box = code.getBoundingClientRect();
  var paddingTop = parseFloat(style.paddingTop);
  // Lines never wrap, so a line's place follows from its number.
  var lineHeight = (box.height - paddingTop - parseFloat(style.paddingBottom)) / lines.length;
  var offset = box.top - pre.getBoundingClientRect().top + paddingTop;

  var bar = document.createElement("nav");
  bar.className = "toc-nav code-index";
  bar.setAttribute("aria-label", "Functions in this file");
  var seen = {};

  lines.forEach(function (line, number) {
    // A definition starts at the margin: "int AudioSource::Play(int sound)".
    var found = /^\w[\w:<>*&\s]*?::(~?\w+)\(/.exec(line) || /^\w+::(~?\w+)\(/.exec(line);
    // Overloads sit next to each other, so the first one stands for them all.
    if (!found || seen["fn " + found[1]]) return;
    seen["fn " + found[1]] = true;

    var place = document.createElement("span");
    place.id = "fn-" + found[1].replace("~", "destroy-");
    place.className = "code-place";
    place.style.top = offset + number * lineHeight + "px";
    pre.appendChild(place);

    var link = document.createElement("a");
    link.href = "#" + place.id;
    link.textContent = found[1];
    bar.appendChild(link);
  });

  if (bar.children.length < 2) return;
  var block = pre.parentNode; // the frame from code-tools.js
  block.parentNode.insertBefore(bar, block);
  window.kaudFollowContents(bar);
};

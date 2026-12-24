// Tools for the technical parts of a post:
//   code blocks       a bar with the language and a copy button, line numbers
//   block equations   a button that copies the LaTeX
//
// `window.kaudCodeTools(code)` does one <code> element. The file viewer
// (_includes/elements/file-viewer.html) calls it once its file has loaded.

(function () {
  "use strict";

  // A button that copies what `text()` returns and says so for a moment.
  function copyButton(label, text) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "copy-button";
    button.textContent = label;
    button.addEventListener("click", function () {
      navigator.clipboard.writeText(text()).then(function () { button.textContent = "Copied"; },
        function () { button.textContent = "Press Ctrl+C"; });
      window.setTimeout(function () { button.textContent = label; }, 1500);
    });
    return button;
  }

  function dressCode(code) {
    var pre = code.parentNode;
    if (pre.parentNode.classList.contains("code-block")) return;
    var source = code.textContent.replace(/\n$/, "");
    // The language written in the markdown, which kramdown puts on a wrapper.
    // The file viewer has it on the code itself.
    var labeled = pre.closest("[class*='language-']") || (code.id ? code : pre);
    var language = (/language-(\S+)/.exec(labeled.className) || [])[1] || "";

    var block = document.createElement("div");
    block.className = "code-block";
    pre.parentNode.insertBefore(block, pre);

    var bar = document.createElement("div");
    bar.className = "code-bar";
    var name = document.createElement("span");
    name.textContent = language === "plaintext" ? "" : language;
    bar.appendChild(name);
    bar.appendChild(copyButton("Copy", function () { return source; }));
    block.appendChild(bar);

    // The numbers are one element beside the code, so selecting code never
    // picks them up. Lines don't wrap, so the two stay level.
    var count = source.split("\n").length;
    if (count > 40) name.textContent += ", " + count + " lines";
    if (count > 3) {
      var numbers = document.createElement("span");
      numbers.className = "code-numbers";
      numbers.setAttribute("aria-hidden", "true");
      // Every tenth is brighter (_sass/_detail.scss), to keep one's place.
      for (var line = 1, text = ""; line <= count; line++) {
        text += (line % 10 ? line : "<b>" + line + "</b>") + "\n";
      }
      numbers.innerHTML = text;
      block.classList.add("has-numbers");
      block.appendChild(numbers);
    }
    block.appendChild(pre);
  }
  window.kaudCodeTools = dressCode;

  function dressEquation(display) {
    var source = display.querySelector("annotation"); // KaTeX keeps the LaTeX here
    if (!source) return;
    display.appendChild(copyButton("Copy LaTeX", function () { return source.textContent; }));
  }

  // After the highlighter and KaTeX, which load on their own.
  window.addEventListener("load", function () {
    document.querySelectorAll(".markdown-body pre > code:not([id^='code-viewer'])").forEach(dressCode);
    document.querySelectorAll(".markdown-body .katex-display").forEach(dressEquation);
  });

})();

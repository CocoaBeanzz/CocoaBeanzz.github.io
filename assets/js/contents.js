// Where the reader is: marks the current section in a page's contents bar
// (_includes/elements/list.html, type="toc"), and fills a line across the
// navbar on posts.

(function () {
  "use strict";

  function followContents(bar) {
    var links = Array.prototype.slice.call(bar.querySelectorAll("a"));
    var headings = links.map(function (link) {
      return document.getElementById(decodeURIComponent(link.hash.slice(1)));
    });
    var current = null;

    // Beside the text on wide screens (_markdown.scss), where it starts at the
    // top of the article. On small ones it stays under the title.
    bar.style.setProperty("--entries", links.length);
    var article = bar.closest(".prose");
    if (article && bar.parentNode === article) {
      var home = document.createComment("contents");
      bar.before(home);
      var wide = window.matchMedia("(min-width: 1200px)");
      var place = function () {
        var hero = article.querySelector(":scope > .project-hero");
        if (!wide.matches) home.after(bar);
        else if (hero) hero.after(bar);
        else article.prepend(bar);
      };
      wide.addEventListener("change", place);
      place();
    }

    function follow() {
      var line = window.innerHeight * 0.35;
      var reached = null;
      headings.forEach(function (heading, index) {
        if (heading && heading.getBoundingClientRect().top < line) reached = links[index];
      });
      if (reached === current) return;
      if (current) current.removeAttribute("aria-current");
      current = reached;
      if (!current) return;
      current.setAttribute("aria-current", "true");
      // Moves the bar only, never the page: sideways under the title, down
      // beside the text.
      var box = bar.getBoundingClientRect(), entry = current.getBoundingClientRect();
      bar.scrollBy({ left: entry.left - box.left - 24, top: entry.top - box.top - box.height / 2, behavior: "smooth" });
    }

    window.addEventListener("scroll", follow, { passive: true });
    follow();
  }

  document.querySelectorAll(".toc-nav").forEach(followContents);
  window.kaudFollowContents = followContents; // for bars made later (code-index.js)

  // Posts also show how far along the reader is, on the navbar's lower edge.
  var post = document.querySelector(".post-header");
  if (post) {
    var trace = document.createElement("span");
    trace.className = "reading-trace";
    document.querySelector(".site-nav").appendChild(trace);
    var end = document.querySelector(".post-neighbors") || document.querySelector(".site-footer");
    var measure = function () {
      var length = end.getBoundingClientRect().top + window.scrollY - window.innerHeight;
      trace.style.transform = "scaleX(" + (length > 0 ? Math.min(1, window.scrollY / length) : 1) + ")";
    };
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    measure();
  }
})();

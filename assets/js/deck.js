// A deck: a row of slides that scrolls sideways and snaps one to the middle.
// Two includes use it, _includes/projects/showcase.html (project screenshots)
// and _includes/projects/cover-flow.html (album covers). Styles: _sass/_deck.scss.
//
// Swiping, snapping and the turn of the covers are plain CSS, so a deck works
// without this script. The script adds:
//   [data-deck-step="-1|1"]   buttons that move one slide
//   [data-deck-thumbs]        a line of links, one per slide, to jump with
//   [data-deck-dial]          the same line bent round a wheel that turns along
//   [data-deck-count]         "3 / 84"
//   [data-deck-abouts]        details, one child per slide. One shows at a time
//   [data-deck-shuffle]       a button that jumps to a slide at random
//   [data-deck-now]           a caption about the slide in the middle
//   [data-deck-play]          a button that starts that slide's release, either
//                             data-soundcloud (an id, played in a copy of the
//                             [data-deck-player] template) or data-video (the
//                             address of a player)
//
// In a cover flow the first click on a cover at the side brings it to the
// middle. The cover in the middle is an ordinary link.

(function () {
  "use strict";

  // A jump farther than this many slides starts this close to its target, so
  // it takes the same moment to arrive whether it crosses 10 covers or 80.
  var LONGEST_GLIDE = 6;

  // Covers moved from the end of a cover flow to before its start, so the
  // newest has neighbors on both sides.
  var WRAPPED = 5;

  var still = window.matchMedia("(prefers-reduced-motion: reduce)");

  function initDeck(deck) {
    var track = deck.querySelector(".deck-track");
    var slides = Array.prototype.slice.call(track.children);
    var wrapped = deck.hasAttribute("data-deck-wrap") ? Math.min(WRAPPED, Math.floor(slides.length / 2)) : 0;
    slides = slides.splice(slides.length - wrapped).concat(slides);
    slides.slice(0, wrapped).reverse().forEach(function (slide) { track.prepend(slide); });
    var strip = deck.querySelector("[data-deck-thumbs]");
    var thumbs = strip ? Array.prototype.slice.call(strip.querySelectorAll("a")) : [];
    var abouts = Array.prototype.slice.call(deck.querySelectorAll("[data-deck-abouts] > *"));
    var now = deck.querySelector("[data-deck-now]");
    var play = deck.querySelector("[data-deck-play]");
    var shuffle = deck.querySelector("[data-deck-shuffle]");
    var steps = Array.prototype.slice.call(deck.querySelectorAll("[data-deck-step]"));
    var player = deck.querySelector(".deck-player");
    var dial = deck.querySelector("[data-deck-dial]");
    var count = deck.querySelector("[data-deck-count]");
    var current = -1;

    // The year of a thumb on the dial: the number of year ticks up to it.
    var years = 0;
    var yearOf = thumbs.map(function (thumb) { return thumb.classList.contains("is-year") ? ++years : years; });

    // Where the track has to be scrolled to for a slide to sit in the middle.
    function placeOf(index) {
      var slide = slides[index];
      return slide.offsetLeft + slide.offsetWidth / 2 - track.clientWidth / 2;
    }

    // Thumbs stay newest first while the slides are wrapped around.
    function thumbOf(index) { return (index - wrapped + slides.length) % slides.length; }

    function goTo(index) {
      index = Math.max(0, Math.min(slides.length - 1, index));
      var from = Math.max(current, 0);
      if (Math.abs(index - from) > LONGEST_GLIDE) {
        track.scrollTo({ left: placeOf(index + (index > from ? -LONGEST_GLIDE : LONGEST_GLIDE)), behavior: "instant" });
      }
      track.scrollTo({ left: placeOf(index), behavior: still.matches ? "instant" : "smooth" });
    }

    function middleSlide() {
      var middle = track.scrollLeft + track.clientWidth / 2;
      var nearest = 0, distance = Infinity;
      slides.forEach(function (slide, index) {
        var away = Math.abs(slide.offsetLeft + slide.offsetWidth / 2 - middle);
        if (away < distance) { distance = away; nearest = index; }
      });
      return nearest;
    }

    // How far the wheel has turned, in slides. 2.5 is halfway to the fourth.
    function turnDial() {
      var first = placeOf(0);
      dial.style.setProperty("--turn", ((track.scrollLeft - first) / (placeOf(1) - first)).toFixed(3));
    }

    function update() {
      if (dial) turnDial();
      var index = middleSlide();
      if (index === current) return;
      current = index;
      slides.forEach(function (slide, other) { slide.classList.toggle("is-current", other === index); });
      abouts.forEach(function (about, other) { about.classList.toggle("is-current", other === index); });
      steps.forEach(function (button) {
        button.disabled = !slides[index + Number(button.dataset.deckStep)];
      });

      var thumb = thumbs[thumbOf(index)];
      thumbs.forEach(function (other) {
        if (other === thumb) other.setAttribute("aria-current", "true");
        else other.removeAttribute("aria-current");
      });
      if (count) {
        count.innerHTML = "<b>" + String(thumbOf(index) + 1).padStart(String(slides.length).length, "0") + "</b> / " + slides.length;
      }
      if (dial) {
        thumbs.forEach(function (other, order) {
          other.classList.toggle("in-year", yearOf[order] === yearOf[thumbOf(index)]);
        });
      }
      if (thumb && !dial) {
        strip.style.setProperty("--at", thumb.offsetLeft + thumb.offsetWidth / 2);
        // Scrolls the strip only. scrollIntoView could move the page as well.
        strip.scrollTo({
          left: thumb.offsetLeft + thumb.offsetWidth / 2 - strip.clientWidth / 2,
          behavior: still.matches ? "instant" : "smooth"
        });
      }

      if (now) {
        var link = slides[index].querySelector("a");
        var title = now.querySelector(".deck-title a");
        title.textContent = slides[index].dataset.title;
        title.href = link.href;
        now.querySelector(".deck-date").textContent = slides[index].dataset.date;
      }
      if (play) play.hidden = !slides[index].dataset.soundcloud && !slides[index].dataset.video;
    }

    var waiting = false;
    track.addEventListener("scroll", function () {
      if (waiting) return;
      waiting = true;
      window.requestAnimationFrame(function () { waiting = false; update(); });
    }, { passive: true });
    // A new width moves every slide, so go back to the one that was showing.
    // Phones also fire this when the address bar hides, at the same width.
    var width = track.clientWidth;
    window.addEventListener("resize", function () {
      if (track.clientWidth === width) return;
      width = track.clientWidth;
      track.scrollTo({ left: placeOf(current), behavior: "instant" });
      current = -1; // redraws the dial and the leader for the new width
      update();
    });

    steps.forEach(function (button) {
      button.addEventListener("click", function () { goTo(current + Number(button.dataset.deckStep)); });
    });

    track.addEventListener("keydown", function (event) {
      var step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      goTo(current + step);
    });

    thumbs.forEach(function (thumb, index) {
      // Its place on the wheel is that of its slide.
      thumb.style.setProperty("--place", (index + wrapped) % slides.length);
      thumb.addEventListener("click", function (event) {
        event.preventDefault();
        goTo((index + wrapped) % slides.length);
      });
    });

    slides.forEach(function (slide, index) {
      slide.addEventListener("click", function (event) {
        if (index === current || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        goTo(index);
      });
    });

    if (shuffle) {
      shuffle.addEventListener("click", function () {
        var pick = Math.floor(Math.random() * (slides.length - 1));
        goTo(pick < current ? pick : pick + 1); // never the one already showing
      });
    }

    if (play) {
      play.addEventListener("click", function () {
        var release = slides[current].dataset;
        player.hidden = false;
        if (release.soundcloud) {
          var copy = deck.querySelector("[data-deck-player]").content.firstElementChild.cloneNode(true);
          copy.dataset.player = copy.dataset.player.replace("RELEASE", release.soundcloud);
          copy.classList.toggle("is-set", release.soundcloud.indexOf("playlists") === 0);
          player.replaceChildren(copy);
          window.initPlayer(copy, true); // assets/js/player.js
          return;
        }
        var frame = document.createElement("iframe");
        frame.src = release.video;
        frame.title = release.title;
        frame.allow = "autoplay; encrypted-media; picture-in-picture";
        player.replaceChildren(frame);
      });
    }

    track.scrollTo({ left: placeOf(wrapped), behavior: "instant" });
    update();
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-deck]"), initDeck);
})();

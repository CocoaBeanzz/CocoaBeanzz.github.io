// Behavior for the content components used in project pages and posts:
//   - image galleries (_includes/elements/carousel.html) and their lightbox
//   - click-to-load YouTube videos (_includes/elements/video.html)
//   - clips that play by themselves in articles (_plugins/article.rb)
//   - slideshows: the About portrait (_includes/about/portrait.html) and the
//     department landing hero (_includes/landing/hero.html)
// Loaded at the end of <body> by _includes/scripts.html. No dependencies.

(function () {
  "use strict";

  // -------------------------------------------------------------------------
  // Lightbox: one shared <dialog> that shows a gallery image at full size.
  // Built on first use. Esc and the backdrop close it (native <dialog>
  // behavior plus the click handler below); arrow keys step through.
  // -------------------------------------------------------------------------

  var lightbox = null;        // the <dialog>, created lazily
  var lightboxImage = null;   // the <img> inside it
  var lightboxCount = null;   // "3 / 10"
  var lightboxSources = [];   // image URLs of the gallery being viewed
  var lightboxIndex = 0;

  function buildLightbox() {
    lightbox = document.createElement("dialog");
    lightbox.className = "lightbox";
    lightbox.innerHTML =
      '<img class="lightbox-image" alt="">' +
      '<button class="lightbox-button lightbox-close" type="button" aria-label="Close"></button>' +
      '<button class="lightbox-button gallery-prev" type="button" aria-label="Previous image"></button>' +
      '<button class="lightbox-button gallery-next" type="button" aria-label="Next image"></button>' +
      '<span class="lightbox-count"></span>';
    document.body.appendChild(lightbox);

    lightboxImage = lightbox.querySelector(".lightbox-image");
    lightboxCount = lightbox.querySelector(".lightbox-count");

    lightbox.querySelector(".lightbox-close").addEventListener("click", function () { lightbox.close(); });
    lightbox.querySelector(".gallery-prev").addEventListener("click", function () { stepLightbox(-1); });
    lightbox.querySelector(".gallery-next").addEventListener("click", function () { stepLightbox(1); });

    // A click that lands on the dialog itself is a click on the backdrop.
    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox) lightbox.close();
    });
    lightbox.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft") stepLightbox(-1);
      if (event.key === "ArrowRight") stepLightbox(1);
    });
  }

  function showLightboxImage() {
    lightboxImage.src = lightboxSources[lightboxIndex];
    lightboxCount.textContent = (lightboxIndex + 1) + " / " + lightboxSources.length;
  }

  // Wraps around at both ends.
  function stepLightbox(direction) {
    var count = lightboxSources.length;
    lightboxIndex = (lightboxIndex + direction + count) % count;
    showLightboxImage();
  }

  function openLightbox(sources, index) {
    if (!lightbox) buildLightbox();
    lightboxSources = sources;
    lightboxIndex = index;
    lightbox.classList.toggle("is-single", sources.length === 1); // no arrows, no count
    showLightboxImage();
    lightbox.showModal();
  }

  // -------------------------------------------------------------------------
  // Galleries: a horizontally scrolling strip of images. The arrow buttons
  // scroll it most of one screen at a time and disable at either end.
  // Clicking an image opens it in the lightbox. Without this script the strip
  // still scrolls and each image is a plain link to its full-size file.
  // -------------------------------------------------------------------------

  // Pictures in an article (_plugins/article.rb) open the same way. Those side
  // by side in a row can be stepped through.
  function initPictureLink(link) {
    var row = link.closest(".picture-row");
    var links = row ? Array.prototype.slice.call(row.querySelectorAll(".picture-link")) : [link];
    link.addEventListener("click", function (event) {
      event.preventDefault();
      openLightbox(links.map(function (other) { return other.getAttribute("href"); }), links.indexOf(link));
    });
  }

  function initGallery(gallery) {
    var track = gallery.querySelector(".gallery-track");
    var previous = gallery.querySelector(".gallery-prev");
    var next = gallery.querySelector(".gallery-next");
    var items = Array.prototype.slice.call(gallery.querySelectorAll(".gallery-item"));
    var sources = items.map(function (item) { return item.getAttribute("href"); });

    function updateButtons() {
      var maxScroll = track.scrollWidth - track.clientWidth;
      previous.disabled = track.scrollLeft <= 1;
      next.disabled = track.scrollLeft >= maxScroll - 1;
    }

    function scrollByPage(direction) {
      track.scrollBy({ left: direction * track.clientWidth * 0.8, behavior: "smooth" });
    }

    previous.addEventListener("click", function () { scrollByPage(-1); });
    next.addEventListener("click", function () { scrollByPage(1); });
    track.addEventListener("scroll", updateButtons, { passive: true });
    window.addEventListener("resize", updateButtons);
    // Image widths are unknown until they load, which changes scrollWidth.
    track.addEventListener("load", updateButtons, true);

    items.forEach(function (item, index) {
      item.addEventListener("click", function (event) {
        event.preventDefault();
        openLightbox(sources, index);
      });
    });

    updateButtons();
  }

  // -------------------------------------------------------------------------
  // Videos: the page shows YouTube's thumbnail with a play button. The player
  // itself (and everything YouTube loads with it) only arrives on click.
  // -------------------------------------------------------------------------

  function initVideo(video) {
    var videoId = video.getAttribute("data-video-id");
    // Extra player settings from the page, e.g. "list=<playlist id>".
    var extraParams = video.getAttribute("data-video-params");
    var poster = video.querySelector(".video-poster");
    var thumbnail = video.querySelector("img");

    // The markup uses the thumbnail size every video has. Swap in the HD one
    // when it exists. For videos without it YouTube answers with a tiny gray
    // placeholder instead of an error, hence the width check.
    // A poster of our own (.is-whole) stays.
    var hdThumbnail = new Image();
    hdThumbnail.onload = function () {
      if (hdThumbnail.naturalWidth > 320) thumbnail.src = hdThumbnail.src;
    };
    if (!thumbnail.classList.contains("is-whole")) hdThumbnail.src = "https://i.ytimg.com/vi/" + videoId + "/maxresdefault.jpg";

    poster.addEventListener("click", function () {
      var player = document.createElement("iframe");
      player.src = "https://www.youtube.com/embed/" + videoId + "?autoplay=1&rel=0" +
        (extraParams ? "&" + extraParams : "");
      player.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      player.allowFullscreen = true;
      player.referrerPolicy = "strict-origin-when-cross-origin";
      video.replaceChild(player, poster);
    });
  }

  // A Play button elsewhere on the page: data-video-play is the id of a hidden
  // box with a video in it, which opens and starts.
  function initVideoPlay(button) {
    button.addEventListener("click", function () {
      var box = document.getElementById(button.getAttribute("data-video-play"));
      var poster = box.querySelector(".video-poster");
      box.hidden = false;
      if (poster) poster.click();
      box.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }

  // -------------------------------------------------------------------------
  // Slideshows: several images stacked in one frame, shown one at a time.
  // Used by the About portrait and the department landing hero. This
  // script only moves the is-showing mark along on a timer. The fade is CSS. With one image, or
  // for visitors who ask their system for reduced motion, the first image
  // simply stays.
  //
  // The time each image stays up is data-slideshow-interval on the frame, in
  // milliseconds, or the default below.
  // -------------------------------------------------------------------------

  var SLIDESHOW_INTERVAL_MS = 7000;

  // A hero also gets a bar with one segment per photo. The segment of the
  // photo on show fills up over its time, and pressing one goes to its photo.
  // With reduced motion nothing changes by itself, but the segments still work.
  //
  // A photo stays while its label (landing/hero.html) is pointed at or has the
  // keyboard's focus, so the link can't change under a click.
  function initSlideshow(frame) {
    var photos = Array.prototype.slice.call(frame.querySelectorAll("img"));
    if (photos.length < 2) return;

    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var interval = parseInt(frame.getAttribute("data-slideshow-interval"), 10) || SLIDESHOW_INTERVAL_MS;
    var hero = frame.closest(".hero");
    var links = hero ? Array.prototype.slice.call(hero.querySelectorAll(".hero-caption")) : [];
    var segments = [];
    var current = 0;
    var timer = null;
    var turnStarted = 0;
    var timeLeft = 0; // of the photo on show, in milliseconds
    var held = false;

    function run() {
      turnStarted = Date.now();
      timer = window.setTimeout(function () { show((current + 1) % photos.length); }, timeLeft);
    }

    function hold(on) {
      if (still || on === held) return;
      held = on;
      hero.classList.toggle("is-held", on); // stops the segment too
      window.clearTimeout(timer);
      if (on) timeLeft = Math.max(0, timeLeft - (Date.now() - turnStarted));
      else run();
    }

    function show(next) {
      // Later images are lazy-loaded. Asking for the one after now means it is
      // ready by the time it comes on screen.
      photos[next].loading = "eager";
      photos[(next + 1) % photos.length].loading = "eager";
      photos[current].classList.remove("is-showing");
      photos[next].classList.add("is-showing");
      segments.forEach(function (segment, index) {
        if (index === next) segment.setAttribute("aria-current", "true");
        else segment.removeAttribute("aria-current");
      });
      links.forEach(function (link) {
        link.classList.toggle("is-showing", Number(link.dataset.slide) === next);
      });
      current = next;
      if (still) return;
      window.clearTimeout(timer);
      timeLeft = interval;
      if (!held) run();
    }

    if (hero) {
      var bar = document.createElement("div");
      bar.className = "hero-segments";
      bar.style.setProperty("--time", interval + "ms");
      segments = photos.map(function (photo, index) {
        var segment = document.createElement("button");
        segment.type = "button";
        segment.setAttribute("aria-label", "Photo " + (index + 1) + " of " + photos.length);
        segment.addEventListener("click", function () { show(index); });
        bar.appendChild(segment);
        return segment;
      });
      hero.appendChild(bar);
      links.forEach(function (link) {
        link.addEventListener("pointerenter", function (event) { if (event.pointerType === "mouse") hold(true); });
        link.addEventListener("pointerleave", function () { hold(false); });
        link.addEventListener("focus", function () { if (link.matches(":focus-visible")) hold(true); });
        link.addEventListener("blur", function () { hold(false); });
      });
    }
    show(0);
  }

  // Moving pictures in articles. One plays while it is in view, so a page of
  // them doesn't download or decode them all at once. A click pauses it until
  // the next click. Visitors who asked their system for less motion keep the
  // still and the browser's controls it comes with.
  function initLoop(clip) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var pausedByHand = false;
    clip.controls = false;
    // play() is refused in some power saving modes. Controls are the way out.
    function play() {
      clip.play().catch(function (problem) {
        if (problem.name === "NotAllowedError") clip.controls = true;
      });
    }
    clip.addEventListener("click", function () {
      if (clip.controls) return;
      pausedByHand = !clip.paused;
      if (pausedByHand) clip.pause();
      else play();
    });
    new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) clip.pause();
      else if (!pausedByHand) play();
    }, { rootMargin: "200px" }).observe(clip);
  }

  Array.prototype.forEach.call(document.querySelectorAll(".article-loop"), initLoop);
  Array.prototype.forEach.call(document.querySelectorAll("[data-video-play]"), initVideoPlay);
  Array.prototype.forEach.call(document.querySelectorAll("[data-slideshow]"), initSlideshow);
  Array.prototype.forEach.call(document.querySelectorAll("[data-gallery]"), initGallery);
  Array.prototype.forEach.call(document.querySelectorAll(".picture-link"), initPictureLink);
  Array.prototype.forEach.call(document.querySelectorAll(".video[data-video-id]"), initVideo);
})();

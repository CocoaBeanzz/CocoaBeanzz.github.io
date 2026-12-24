// Depth for banner photos: the photo drifts slowly from side to side, near things a little
// farther than far ones.
//
// A photo takes part when its <img> has data-depth, the address of its depth
// map (_plugins/depth.rb). The plain photo is always there. The moving one is
// laid over it once it is ready, so a browser that can't draw it, or a visitor
// who asked for less motion, just sees the photo. Drawn by img-auto-parallax
// (vendor/img-auto-parallax).

const STRENGTH = 0.016; // farthest shift, as a part of the photo's height
const SWING = 0.6;      // how much of STRENGTH the drift uses
const PERIOD_S = 7;     // seconds across and back
const EASE_IN_S = 5;    // seconds until the drift is at its full width
const FADE_MS = 600;    // the slideshow's own fade, see .hero-slides in _landing.scss

const still = window.matchMedia("(prefers-reduced-motion: reduce)");

// At rest the copy lies exactly over the photo, so its fade-in can't be seen.
// It starts there, and swings wider until EASE_IN_S.
function drift(moving) {
  const start = performance.now();
  function step(now) {
    if (!moving.isConnected) return;
    const seconds = (now - start) / 1000;
    if (moving.getBoundingClientRect().bottom > 0) { // not once scrolled past
      const swell = Math.min(1, seconds / EASE_IN_S);
      const reach = SWING * swell * swell * (3 - 2 * swell);
      moving.setPointer(reach * Math.sin(seconds * 2 * Math.PI / PERIOD_S),
        reach * 0.6 * Math.sin(seconds * 2 * Math.PI / (PERIOD_S * 1.6)));
    }
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

async function addDepth(photo) {
  await photo.decode();
  const moving = document.createElement("img-auto-parallax");
  moving.className = "hero-depth";
  moving.style.objectPosition = photo.style.objectPosition;
  moving.setAttribute("src", photo.currentSrc);
  moving.setAttribute("src-depth", photo.dataset.depth);
  moving.setAttribute("strength", STRENGTH);
  // Moved by drift() alone. Any other trigger follows the mouse or the phone's
  // tilt, and an unknown one counts as "auto", which does both. The library's
  // own idle sway starts in the middle of its swing, so the photo would jump.
  moving.setAttribute("trigger", "manual");
  moving.setAttribute("alt", "");
  moving.addEventListener("parallax-ready", () => {
    moving.classList.add("is-ready");
    drift(moving);
  }, { once: true });
  moving.addEventListener("parallax-error", () => moving.remove(), { once: true });
  photo.after(moving);
  return moving;
}

// Only the photo that is showing has a moving copy. In a slideshow the copy is
// taken away with its photo and the next one gets its own.
function follow(frame) {
  const photos = [...frame.querySelectorAll("img[data-depth]")];
  let shown = null, copy = null;

  function update() {
    const next = photos.find((photo) => photo.classList.contains("is-showing")) || null;
    if (next === shown) return;
    shown = next;
    const old = copy;
    copy = next && addDepth(next).catch(() => null);
    if (old) old.then((moving) => {
      if (!moving) return;
      moving.classList.remove("is-ready");
      setTimeout(() => moving.remove(), FADE_MS);
    });
  }

  new MutationObserver(update).observe(frame, { subtree: true, attributeFilter: ["class"] });
  update();
}

const frames = [...document.querySelectorAll(".hero-frame")].filter((frame) => frame.querySelector("[data-depth]"));
if (frames.length && !still.matches) {
  import("./vendor/img-auto-parallax/define.mjs").then(() => frames.forEach(follow));
}

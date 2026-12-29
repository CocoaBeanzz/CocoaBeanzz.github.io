// Depth for banner photos: the view pans slowly along a straight, slightly tilted line, and
// near things move a little farther than far ones.
//
// A photo takes part when its <img> has data-depth, the address of its depth
// map (_plugins/depth.rb). The plain photo is always there. The moving one is
// laid over it once it is ready, so a browser that can't draw it, or a visitor
// who asked for less motion, just sees the photo. Drawn by img-auto-parallax
// (vendor/img-auto-parallax).

const STRENGTH = 0.022; // farthest shift, as a part of the photo's height
const TILT = 0.2;       // rise of the pan against its run. 0 is level
const PAN_S = 8;        // seconds from the middle to one side. A slide is up for 8, so it
                        // pans one way for as long as it shows. Longer, and it turns back.
const EASE_IN_S = 1.5;  // seconds until the pan is at full speed
const FADE_MS = 600;    // the slideshow's own fade, see .hero-slides in _landing.scss

const still = window.matchMedia("(prefers-reduced-motion: reduce)");

// At rest the copy lies exactly over the photo, so its fade-in can't be seen.
// The pan starts from there and picks up speed until EASE_IN_S.
function pan(moving) {
  const start = performance.now();
  function step(now) {
    if (!moving.isConnected) return;
    if (moving.getBoundingClientRect().bottom > 0) { // not once scrolled past
      const seconds = Math.max(0, now - start) / 1000;
      const moved = seconds < EASE_IN_S ? seconds * seconds / (2 * EASE_IN_S) : seconds - EASE_IN_S / 2;
      const across = Math.sin(moved * Math.PI / (2 * PAN_S));
      moving.setPointer(across, across * TILT);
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
  // Moved by pan() alone. Any other trigger follows the mouse or the phone's
  // tilt, and an unknown one counts as "auto", which does both. The library's
  // own idle sway starts in the middle of its swing, so the photo would jump.
  moving.setAttribute("trigger", "manual");
  moving.setAttribute("alt", "");
  moving.addEventListener("parallax-ready", () => {
    moving.classList.add("is-ready");
    pan(moving);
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

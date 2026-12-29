// A release's cover while its music plays (_includes/elements/art-frame.html).
//
// The frame lights up as far as the track has played. Where the music jumps in
// level, a few strips of the picture slip sideways with their colors pulled
// apart, for a sixth of a second. The jumps are the track's own, from the
// waveform SoundCloud publishes: about ten readings a second for a song of
// three minutes. Between them the picture is untouched.
//
// Used by assets/js/player.js. With reduced motion on, only the frame moves.

(function () {
  "use strict";

  var STRONGEST = 0.06;      // of all the rises in a track, the share that count as a hit
  var SLIP_MS = 170;
  var REST_MS = 520;         // at least this long between two, well under any flicker limit
  var FARTHEST = 0.05;       // how far a strip slips, of the picture's width
  var SPLIT = 0.012;         // how far the colors part, of the picture's width
  var STRIPS = 4;
  var SIZE = 640;            // px, the canvas's own. The page scales it

  function initPlayerArt(box) {
    var picture = box.querySelector("img");
    var canvas = box.querySelector(".art-signal");
    var lit = box.querySelector(".art-frame-lit");
    var still = window.matchMedia("(prefers-reduced-motion: reduce)");
    var pen = canvas.getContext("2d");

    var channels = null;     // the picture's red, green and blue, a canvas each
    var channelsOf = "";     // the picture they were made from
    var hits = [];           // per reading of the waveform, 0 or a strength up to 1
    var running = false;
    var place = 0, duration = 0, placedAt = 0; // the last report, and when it came
    var slip = null;         // { until, strength, strips }
    var lastSlip = 0;
    var lastReading = -1;

    canvas.width = canvas.height = SIZE;

    function splitColors() {
      if (channelsOf === picture.currentSrc) return;
      channelsOf = picture.currentSrc;
      channels = ["#f00", "#0f0", "#00f"].map(function (color) {
        var layer = document.createElement("canvas");
        layer.width = layer.height = SIZE;
        var brush = layer.getContext("2d");
        brush.fillStyle = "#000";
        brush.fillRect(0, 0, SIZE, SIZE);
        // Whole, as object-fit: contain shows it.
        var scale = SIZE / Math.max(picture.naturalWidth, picture.naturalHeight);
        var width = picture.naturalWidth * scale, height = picture.naturalHeight * scale;
        brush.drawImage(picture, (SIZE - width) / 2, (SIZE - height) / 2, width, height);
        brush.globalCompositeOperation = "multiply";
        brush.fillStyle = color;
        brush.fillRect(0, 0, SIZE, SIZE);
        return layer;
      });
    }

    function pickStrips(strength) {
      var strips = [];
      for (var count = 0; count < STRIPS; count++) {
        strips.push({
          top: Math.random() * SIZE,
          height: SIZE * (0.02 + Math.random() * 0.09),
          shift: (Math.random() * 2 - 1) * FARTHEST * strength * SIZE
        });
      }
      return strips;
    }

    function drawSlip(strength) {
      pen.clearRect(0, 0, SIZE, SIZE);
      slip.strips.forEach(function (strip) {
        pen.globalCompositeOperation = "source-over";
        pen.fillStyle = "#000";
        pen.fillRect(0, strip.top, SIZE, strip.height);
        // Red, green and blue add up to the picture again where they meet.
        pen.globalCompositeOperation = "lighter";
        channels.forEach(function (layer, channel) {
          var x = strip.shift * strength + (channel - 1) * SPLIT * SIZE * strength;
          pen.drawImage(layer, 0, strip.top, SIZE, strip.height, x, strip.top, SIZE, strip.height);
        });
      });
    }

    function frame(now) {
      if (!running) {
        pen.clearRect(0, 0, SIZE, SIZE);
        return;
      }
      window.requestAnimationFrame(frame);
      // SoundCloud reports a few times a second. Go on from the last report.
      var fraction = place + (now - placedAt) / duration;
      var reading = Math.floor(fraction * hits.length);
      if (reading !== lastReading) {
        lastReading = reading;
        if (hits[reading] && now - lastSlip > REST_MS && picture.complete && picture.naturalWidth) {
          splitColors();
          lastSlip = now;
          slip = { until: now + SLIP_MS, strips: pickStrips(hits[reading]) };
        }
      }
      if (!slip) return;
      if (now > slip.until) {
        slip = null;
        pen.clearRect(0, 0, SIZE, SIZE);
      } else {
        drawSlip((slip.until - now) / SLIP_MS);
      }
    }

    return {
      // The waveform of the track on show, 0 to 1 each.
      listen: function (samples) {
        var rises = samples.map(function (sample, index) { return Math.max(0, sample - (samples[index - 1] || 0)); });
        var ranked = rises.slice().sort(function (a, b) { return b - a; });
        var enough = Math.max(0.01, ranked[Math.floor(ranked.length * STRONGEST)] || 0);
        var most = ranked[0] || 1;
        hits = rises.map(function (rise) { return rise >= enough ? 0.45 + 0.55 * rise / most : 0; });
      },
      // Where playing has got to, 0 to 1, in a track of so many milliseconds.
      place: function (fraction, trackDuration) {
        place = fraction;
        duration = trackDuration;
        placedAt = performance.now();
        lit.style.strokeDashoffset = 1 - fraction;
      },
      run: function (isPlaying) {
        var wasRunning = running;
        running = isPlaying && !still.matches;
        placedAt = performance.now();
        if (running && !wasRunning) window.requestAnimationFrame(frame);
      }
    };
  }

  window.initPlayerArt = initPlayerArt;
})();

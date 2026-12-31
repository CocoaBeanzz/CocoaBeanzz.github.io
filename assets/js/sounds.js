// Short sounds in articles (_plugins/article.rb, _sass/_sounds.scss).
//
// A .sounds figure has a row per sound, each with its name and an <audio>
// with the browser's controls. This script puts a waveform in their place.
// The rows of a figure share one scale for time and one for level, so sounds
// can be compared by looking at them. A click on a waveform plays from there.
//
// Nothing loads until the figure nears the screen. If a sound can't be read,
// its row keeps the browser's controls.

(function () {
  "use strict";

  var BAR_PX = 2;
  var BAR_GAP_PX = 1;
  var VOLUME_KEY = "player-volume"; // the one of the SoundCloud player, 0 to 100

  var playing = null; // the one <audio> that makes sound, on the whole page

  function volume() {
    try {
      var saved = parseInt(window.localStorage.getItem(VOLUME_KEY), 10);
      return saved >= 0 && saved <= 100 ? saved / 100 : 1;
    } catch (error) { return 1; }
  }

  // Decoding needs no permission to play, so an offline context does it.
  function decode(bytes) {
    return new Promise(function (resolve, reject) {
      new window.OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes, resolve, reject);
    });
  }

  function loudest(sound, from, to) {
    var peak = 0;
    for (var c = 0; c < sound.numberOfChannels; c++) {
      var samples = sound.getChannelData(c);
      for (var i = Math.floor(from); i < to && i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
    }
    return peak;
  }

  function initRow(row) {
    var audio = row.querySelector("audio");
    var button = row.querySelector("button");
    var canvas = document.createElement("canvas");
    var length = document.createElement("span");
    var address = audio.getAttribute("src");
    var bars = [], width = 0;

    // `scale` has the seconds and the peak that fill a row of this figure.
    row.measure = function (scale) {
      if (!row.sound) return;
      width = canvas.clientWidth;
      bars = [];
      var step = scale.seconds * row.sound.sampleRate * (BAR_PX + BAR_GAP_PX) / width;
      for (var at = 0; at < row.sound.length; at += step) bars.push(loudest(row.sound, at, at + step) / scale.peak);
      row.seconds = scale.seconds;
      draw();
    };

    function draw() {
      var density = window.devicePixelRatio || 1;
      var height = canvas.clientHeight;
      canvas.width = width * density;
      canvas.height = height * density;
      var pen = canvas.getContext("2d");
      var style = getComputedStyle(canvas); // the accent, worked out, as in player.js
      var played = audio.currentTime / row.seconds * width;
      pen.scale(density, density);
      bars.forEach(function (level, bar) {
        var left = bar * (BAR_PX + BAR_GAP_PX);
        var tall = Math.max(1, level * height);
        pen.fillStyle = left < played ? style.color : style.getPropertyValue("--trace");
        pen.fillRect(left, (height - tall) / 2, BAR_PX, tall);
      });
    }

    function follow() {
      draw();
      if (!audio.paused) window.requestAnimationFrame(follow);
    }

    function stop() {
      audio.pause();
      audio.currentTime = 0;
    }

    function playFrom(seconds) {
      if (playing && playing !== audio) { playing.pause(); playing.currentTime = 0; }
      playing = audio;
      audio.volume = volume();
      audio.currentTime = seconds;
      // Refused in some power saving modes. The browser's controls are the way out.
      audio.play().catch(function (problem) { if (problem.name === "NotAllowedError") audio.controls = true; });
    }

    button.addEventListener("click", function () {
      if (audio.paused) playFrom(0);
      else stop();
    });
    canvas.addEventListener("click", function (event) {
      var seconds = event.offsetX / canvas.clientWidth * row.seconds;
      if (seconds < row.sound.duration) playFrom(seconds);
    });
    audio.addEventListener("play", function () { row.classList.add("is-playing"); follow(); });
    audio.addEventListener("pause", function () { row.classList.remove("is-playing"); });
    audio.addEventListener("ended", function () { audio.currentTime = 0; });
    audio.addEventListener("seeked", draw);

    return fetch(address)
      .then(function (answer) {
        if (!answer.ok) throw new Error(answer.status);
        return answer.blob();
      })
      .then(function (file) {
        return file.arrayBuffer().then(decode).then(function (sound) {
          row.sound = sound;
          audio.src = URL.createObjectURL(file); // here already, so it starts at once
          audio.controls = false;
          length.className = "sound-length";
          length.textContent = sound.duration.toFixed(1) + " s";
          row.append(canvas, length);
          row.classList.add("is-drawn");
        });
      })
      .catch(function () { /* the browser's controls stay */ });
  }

  function initFigure(figure) {
    var rows = Array.prototype.slice.call(figure.querySelectorAll(".sound"));
    Promise.all(rows.map(initRow)).then(function () {
      var sounds = rows.map(function (row) { return row.sound; }).filter(Boolean);
      if (!sounds.length) return;
      var scale = {
        seconds: Math.max.apply(null, sounds.map(function (sound) { return sound.duration; })),
        peak: Math.max.apply(null, sounds.map(function (sound) { return loudest(sound, 0, sound.length); })) || 1
      };
      // Also runs once by itself, for the first drawing.
      new ResizeObserver(function () {
        rows.forEach(function (row) { row.measure(scale); });
      }).observe(figure);
    });
  }

  if (!window.OfflineAudioContext || !window.IntersectionObserver || !window.ResizeObserver) return;
  var near = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      near.unobserve(entry.target);
      initFigure(entry.target);
    });
  }, { rootMargin: "600px" });
  Array.prototype.forEach.call(document.querySelectorAll(".sounds"), function (figure) { near.observe(figure); });
})();

// The site's own SoundCloud player (_includes/elements/soundcloud.html,
// _sass/_player.scss).
//
// SoundCloud's embed sits invisibly behind the panel and does the playing. This
// script drives it through SoundCloud's Widget API
// (https://developers.soundcloud.com/docs/api/html5-widget) and draws what it
// reports. If the API can't be reached, or Play brings no sound, the embed is
// shown as it is (showPlainEmbed).
//
// Every .player with a data-player address on the page starts by itself. One
// added later needs window.initPlayer(element, playAtOnce).

(function () {
  "use strict";

  var API_URL = "https://w.soundcloud.com/player/api.js";
  var READY_TIMEOUT_MS = 15000;
  // Safari may refuse to start sound in a frame that wasn't itself clicked.
  var SOUND_TIMEOUT_MS = 8000;
  // Track names arrive in batches after the player says it is ready.
  var NAMES_RETRY_MS = 400;
  var NAMES_TRIES = 40;
  var BAR_PX = 2;
  var BAR_GAP_PX = 1;
  // Lines of a track's description that hold a link. They list the stores,
  // which releases have buttons for.
  var LINK_LINE = /https?:\/\/|www\./i;
  var VOLUME_KEY = "player-volume"; // in localStorage, 0 to 100

  var apiLoading = null;   // one download, however many players a page has
  var pauseActive = null;  // pauses the player that is making sound

  function loadApi() {
    apiLoading = apiLoading || new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = API_URL;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
    return apiLoading;
  }

  // Storage can be turned off, which throws.
  function savedVolume() {
    try {
      var saved = parseInt(window.localStorage.getItem(VOLUME_KEY), 10);
      return saved >= 0 && saved <= 100 ? saved : 100;
    } catch (error) { return 100; }
  }

  function saveVolume(volume) {
    try { window.localStorage.setItem(VOLUME_KEY, volume); } catch (error) { /* only for this page, then */ }
  }

  // iPhones and iPads leave volume to the buttons on their side.
  function canSetVolume() {
    var probe = document.createElement("audio");
    probe.volume = 0.5;
    return probe.volume === 0.5;
  }

  // 185000 -> "3:05", 3725000 -> "1:02:05"
  function clock(ms) {
    var seconds = Math.floor(ms / 1000);
    var hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60;
    var tail = String(seconds % 60).padStart(2, "0");
    return hours ? hours + ":" + String(minutes).padStart(2, "0") + ":" + tail : minutes + ":" + tail;
  }

  // "2023-12-22T00:00:00Z" -> "Dec 2023"
  function month(date) {
    return new Date(date).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  }

  // A track's description without its store links, and without a line that only
  // leads up to them ("Available on:"). Empty when nothing is left.
  function notesOf(track) {
    var lines = (track.description || "").split(/\r?\n/).map(function (line) { return line.trim(); });
    var kept = lines.filter(function (line, index) {
      var next = lines.slice(index + 1).find(Boolean) || "";
      return !LINK_LINE.test(line) && !(line.endsWith(":") && LINK_LINE.test(next));
    });
    var notes = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    return notes.toLowerCase() === track.title.toLowerCase() ? "" : notes;
  }

  function initPlayer(root, playAtOnce) {
    var source = root.querySelector(".player-source");
    var cover = root.querySelector(".player-art img");
    var hasOwnCover = cover.hasAttribute("src");
    var title = root.querySelector("[data-title]");
    var details = root.querySelector("[data-details]");
    var place = root.querySelector("[data-place]");
    var trackLink = root.querySelector("[data-soundcloud]");
    var playButton = root.querySelector("[data-play]");
    var steps = Array.prototype.slice.call(root.querySelectorAll("[data-step]"));
    var volume = root.querySelector("[data-volume]");
    var canvas = root.querySelector(".player-wave canvas");
    var seek = root.querySelector("[data-seek]");
    var elapsed = root.querySelector("[data-elapsed]");
    var length = root.querySelector("[data-length]");
    var about = root.querySelector("[data-about]"); // not where the page has the text
    var notes = root.querySelector("[data-notes]");
    var more = root.querySelector("[data-more]");
    var list = root.querySelector(".player-list");
    // Only the large form's cover has the frame and moves (player-art.js).
    var art = root.querySelector(".art-frame") ? window.initPlayerArt(root.querySelector(".player-art")) : null;

    var widget = null;
    var starting = false;
    var wanted = false;   // Play was pressed before SoundCloud was ready
    var tracks = [];
    var rows = [];
    var current = 0;      // the track on show
    var loaded = 0;       // the track SoundCloud has loaded. Differs after stepping while paused
    var playing = false;
    var position = 0;     // 0 to 1
    var startAt = null;   // a place picked before the track was playing, 0 to 1
    var samples = [];     // the waveform on show, 0 to 1 each
    var waveforms = {};   // by address, so going back to a track doesn't fetch again
    var soundTimer = null;

    function showPlainEmbed() {
      window.clearTimeout(soundTimer);
      showPlaying(false);
      root.classList.add("is-plain");
      source.firstElementChild.removeAttribute("tabindex");
    }

    // ----- Drawing -----

    function drawWave() {
      var scale = window.devicePixelRatio || 1;
      var width = canvas.clientWidth, height = canvas.clientHeight;
      canvas.width = width * scale;
      canvas.height = height * scale;
      var pen = canvas.getContext("2d");
      // The accent is a color-mix() that a canvas can't take, so the stylesheet
      // sets it as the canvas's text color and it is read back worked out.
      var style = getComputedStyle(canvas);
      var played = style.color, waiting = style.getPropertyValue("--trace");
      pen.scale(scale, scale);
      var bars = Math.floor(width / (BAR_PX + BAR_GAP_PX));
      for (var bar = 0; bar < bars; bar++) {
        // The average, not the peak: loud masters would be a solid block.
        var from = Math.floor(bar / bars * samples.length);
        var to = Math.max(from + 1, Math.floor((bar + 1) / bars * samples.length));
        var stretch = samples.slice(from, to);
        var level = stretch.reduce(function (sum, sample) { return sum + sample; }, 0) / (stretch.length || 1);
        var tall = Math.max(1, level * height);
        pen.fillStyle = bar / bars < position ? played : waiting;
        pen.fillRect(bar * (BAR_PX + BAR_GAP_PX), height - tall, BAR_PX, tall);
      }
    }

    function showPosition(fraction) {
      var duration = tracks[current].duration;
      position = fraction;
      seek.value = Math.round(fraction * 1000);
      seek.setAttribute("aria-valuetext", clock(fraction * duration) + " of " + clock(duration));
      elapsed.textContent = clock(fraction * duration);
      if (art) art.place(fraction, duration);
      drawWave();
    }

    function loadWaveform(address) {
      waveforms[address] = waveforms[address] || fetch(address)
        .then(function (answer) { return answer.json(); })
        .then(function (wave) {
          return wave.samples.map(function (sample) { return sample / wave.height; });
        })
        .catch(function () { return []; }); // a flat line, and seeking still works
      waveforms[address].then(function (wave) {
        if (tracks[current].waveform_url !== address) return; // moved on meanwhile
        samples = wave;
        if (art) art.listen(wave);
        drawWave();
      });
    }

    // Who, what kind and when. A release has its name and date over the player.
    function showDetails(track) {
      var facts = [track.genre];
      if (!root.classList.contains("is-stage")) {
        facts.unshift(track.user.username);
        facts.push(month(track.release_date || track.display_date));
      }
      details.replaceChildren.apply(details, facts.filter(Boolean).map(function (fact) {
        var span = document.createElement("span");
        span.textContent = fact;
        return span;
      }));
    }

    function openNotes(open) {
      about.classList.toggle("is-open", open);
      more.setAttribute("aria-expanded", String(open));
      more.textContent = open ? "Less" : "More";
      notes.scrollTop = 0;
      fitNotes();
    }

    // The button is only there when the closed text is cut off.
    function fitNotes() {
      if (about) more.hidden = !about.classList.contains("is-open") && notes.scrollHeight <= notes.clientHeight + 1;
    }

    function showNotes(track) {
      if (!about) return;
      notes.textContent = notesOf(track);
      about.hidden = !notes.textContent;
      openNotes(false);
    }

    function showTrack(index) {
      var track = tracks[index];
      current = index;
      if (!hasOwnCover) {
        // Artwork addresses end in the size. "large" is only 100px.
        cover.src = (track.artwork_url || track.user.avatar_url).replace("-large.", "-t500x500.");
      }
      title.textContent = title.title = track.title;
      trackLink.href = track.permalink_url;
      showDetails(track);
      showNotes(track);
      place.textContent = tracks.length > 1 ? (index + 1) + " / " + tracks.length : "";
      length.textContent = clock(track.duration);
      steps.forEach(function (button) { button.disabled = !tracks[index + Number(button.dataset.step)]; });
      rows.forEach(function (row, other) {
        if (other === index) row.setAttribute("aria-current", "true");
        else row.removeAttribute("aria-current");
        row.tabIndex = other === index ? 0 : -1; // one Tab stop, arrows from there
      });
      if (rows.length) showRow(rows[index]);
      samples = [];
      showPosition(0);
      loadWaveform(track.waveform_url);
    }

    // Scrolls the list only. scrollIntoView could move the page as well.
    function showRow(row) {
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
      }
    }

    function showPlaying(isPlaying) {
      playing = isPlaying;
      playButton.textContent = isPlaying ? "Pause" : "Play";
      root.classList.toggle("is-playing", isPlaying);
      if (art) art.run(isPlaying);
    }

    function showVolume() {
      volume.parentNode.style.setProperty("--level", volume.value + "%");
    }

    // ----- Playing -----

    // A cover flow replaces its player when another release is played, and
    // SoundCloud's script throws when asked to pause a frame that is gone.
    function pause() { if (root.isConnected) widget.pause(); }

    function play() {
      if (!tracks.length) {
        wanted = true;
        playButton.textContent = "Loading";
        start();
        return;
      }
      if (loaded !== current) {
        widget.skip(current);
        loaded = current;
      }
      widget.play();
      window.clearTimeout(soundTimer);
      soundTimer = window.setTimeout(showPlainEmbed, SOUND_TIMEOUT_MS);
    }

    function step(by) {
      if (!tracks[current + by]) return;
      showTrack(current + by);
      startAt = null;
      if (playing) play(); // paused, it only changes what Play will play
    }

    function listenToWidget() {
      var events = window.SC.Widget.Events;
      widget.bind(events.PLAY, function () {
        if (pauseActive && pauseActive !== pause) pauseActive();
        pauseActive = pause;
        showPlaying(true);
        // SoundCloud goes on to the next track by itself.
        widget.getCurrentSoundIndex(function (index) {
          loaded = index;
          if (index !== current) showTrack(index);
        });
      });
      widget.bind(events.PAUSE, function () {
        window.clearTimeout(soundTimer);
        showPlaying(false);
      });
      widget.bind(events.FINISH, function () { showPlaying(false); });
      widget.bind(events.ERROR, showPlainEmbed);
      widget.bind(events.PLAY_PROGRESS, function (progress) {
        // A late report about the track before, or about one paused and left.
        if (loaded !== current || progress.soundId !== tracks[current].id) return;
        if (progress.currentPosition > 0) window.clearTimeout(soundTimer);
        if (startAt !== null) {
          widget.seekTo(startAt * tracks[current].duration);
          startAt = null;
          return;
        }
        showPosition(progress.relativePosition);
      });
    }

    // ----- Setting up -----

    function buildList() {
      rows = tracks.map(function (track, index) {
        var row = document.createElement("button");
        row.type = "button";
        [index + 1, track.title, clock(track.duration)].forEach(function (text) {
          var cell = document.createElement("span");
          cell.textContent = text;
          row.appendChild(cell);
        });
        row.addEventListener("click", function () {
          startAt = null;
          showTrack(index);
          play();
        });
        var item = document.createElement("li");
        item.appendChild(row);
        list.appendChild(item);
        return row;
      });
    }

    function listenToPanel() {
      playButton.addEventListener("click", function () {
        if (playing) pause();
        else play();
      });
      steps.forEach(function (button) {
        button.disabled = true; // until the tracks are known
        button.addEventListener("click", function () { step(Number(button.dataset.step)); });
      });
      seek.addEventListener("input", function () {
        if (!tracks.length) return;
        var fraction = seek.value / 1000;
        showPosition(fraction);
        // SoundCloud can only seek in a track that is playing. Otherwise Play
        // starts from here.
        if (playing && loaded === current) widget.seekTo(fraction * tracks[current].duration);
        else startAt = fraction;
      });
      volume.value = savedVolume();
      volume.parentNode.hidden = !canSetVolume();
      showVolume();
      volume.addEventListener("input", function () {
        showVolume();
        saveVolume(volume.value);
        if (widget) widget.setVolume(Number(volume.value));
      });
      list.addEventListener("keydown", function (event) {
        var by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        var next = by && rows[rows.indexOf(document.activeElement) + by];
        if (!next) return;
        event.preventDefault();
        next.focus();
      });
      if (more) {
        more.addEventListener("click", function () { openNotes(!about.classList.contains("is-open")); });
      }
      new ResizeObserver(function () {
        drawWave();
        fitNotes();
      }).observe(canvas);
    }

    function showTracks(sounds) {
      tracks = sounds;
      root.classList.toggle("is-set", tracks.length > 1);
      if (tracks.length > 1) buildList();
      listenToWidget();
      // Another player on the page may have changed it since.
      volume.value = savedVolume();
      showVolume();
      widget.setVolume(Number(volume.value));
      showTrack(0);
      if (wanted) play();
    }

    function collectTracks(triesLeft) {
      widget.getSounds(function (sounds) {
        var named = sounds.filter(function (sound) { return sound.title; });
        if (named.length < sounds.length && triesLeft) {
          window.setTimeout(function () { collectTracks(triesLeft - 1); }, NAMES_RETRY_MS);
          return;
        }
        // Skipping goes by place in the set, so a gap in the names would put
        // every track after it one off.
        if (!named.length || named.length < sounds.length) showPlainEmbed();
        else showTracks(sounds);
      });
    }

    function start() {
      if (starting) return;
      starting = true;
      var frame = document.createElement("iframe");
      frame.title = "SoundCloud player";
      frame.allow = "autoplay; encrypted-media";
      frame.src = root.dataset.player;
      frame.tabIndex = -1;
      source.replaceChildren(frame);
      var readyTimer = window.setTimeout(showPlainEmbed, READY_TIMEOUT_MS);
      loadApi().then(function () {
        widget = window.SC.Widget(frame);
        widget.bind(window.SC.Widget.Events.READY, function () {
          if (root.classList.contains("is-plain") || tracks.length) return;
          window.clearTimeout(readyTimer);
          collectTracks(NAMES_TRIES);
        });
      }, showPlainEmbed);
    }

    listenToPanel();
    if (playAtOnce) {
      play();
      return;
    }
    // SoundCloud is only contacted once the player is about to be seen.
    new IntersectionObserver(function (entries, observer) {
      if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
      observer.disconnect();
      start();
    }, { rootMargin: "600px" }).observe(root);
  }

  window.initPlayer = initPlayer;
  Array.prototype.forEach.call(document.querySelectorAll(".player[data-player]"), function (root) {
    initPlayer(root, false);
  });
})();

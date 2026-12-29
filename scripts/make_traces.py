"""Draws the site's small signal drawings as SVGs. Needs only Python.

    python scripts/make_traces.py

To change one, edit the settings below or replace scripts/traces/melody.mid, then
run it again. It writes docs/assets/images/site/traces/, and _sass/_drawings.scss
places the drawings on the pages.

Everything is computed rather than sketched, so anybody who checks finds that it
adds up: the footer decodes, the harmonics sum to a square wave, the room's
impulse response has the same echoes as the room in the background.
"""
import math
import struct
import sys
from pathlib import Path

# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------

# The line over the footer, sent as serial data. Plain ASCII, 10 characters at most.
FOOTER_TEXT = "KAUD.IO"

# The melody on K Presto's staff, any MIDI file exported from a DAW. The first
# track with notes is used, and only the top note of a chord.
MELODY = Path(__file__).resolve().parent / "traces/melody.mid"
# "auto", or a name such as "D major", "F# minor" or "Bb major". Auto takes the
# key in the file, or works it out from the notes if the file has none. Files that
# say C major count as none, since that is what DAWs write when no key was set.
MELODY_KEY = "auto"
MELODY_TIMES = 2  # how often it plays before the staff runs on empty
MELODY_OPACITY = 0.36
# How the notes are played comes from the file, on a grid of sixteenths. Notes that
# touch or overlap get a slur, up to the next bar line. A note that stops well
# before the grid gets a staccato dot (a 32nd on a sixteenth, say). The rest of a
# gap is written as rests. Slurs can be turned off with False.
MELODY_SLURS = True

# Development's spectrum: a sawtooth through a resonant lowpass.
SAW_HZ = 55
CUTOFF_HZ = 1800
RESONANCE = 3  # Q

# Games' room, in the background's px (1440 x 1056): left, top, right, bottom,
# then where the sound is played and where it is heard. The echoes follow.
ROOM = (840, 130, 1370, 520)
SOURCE, LISTENER = (930, 430), (1265, 235)
WALL_LEVEL = 0.8  # what a wall gives back of the sound

# The 404 page's filter. A radius over 1 is outside the unit circle, where it
# blows up. Closer to 1 takes longer.
POLE_RADIUS, POLE_ANGLE = 1.12, math.radians(40)

# ---------------------------------------------------------------------------

OUT = Path(__file__).resolve().parent.parent / "docs/assets/images/site/traces"


def save(name, width, height, body, stroke="#fff"):
    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' width='{width}' height='{height}' "
           f"viewBox='0 0 {width} {height}' fill='none' stroke='{stroke}'>{body}</svg>\n")
    (OUT / f"{name}.svg").write_text(svg, encoding="utf-8", newline="\n")


def num(value):
    return f"{value:.2f}".rstrip("0").rstrip(".")


def polyline(points):
    return "M" + "L".join(f"{num(x)} {num(y)}" for x, y in points)


def path(d, extra=""):
    return f"<path d='{d}' {extra}/>"


# ---------------------------------------------------------------------------
# Small drawings beside lines
# ---------------------------------------------------------------------------

def harmonics(count):
    """The trace under an article's nth heading: the first n odd harmonics of a
    square wave. One heading is a sine, eight are nearly square."""
    left, right, middle, cycles = 100, 196, 12.5, 4

    def wave(x):
        phase = (x - left) / (right - left) * cycles * 2 * math.pi
        return middle - 5 * sum(math.sin(k * phase) / k for k in range(1, 2 * count, 2))

    curve = [(left + i / 4, wave(left + i / 4)) for i in range((right - left) * 4 + 1)]
    line = f"M82 3.5L91 12.5H{left}L" + polyline(curve)[1:] + "H206L215 3.5"
    save(f"harmonics-{count}", 230, 20, path(line, "opacity='.5' stroke-linejoin='round'"))


def serial(text):
    """Text as a UART sends it: idle high, then for each character a low start
    bit, 8 bits with the lowest first, and a high stop bit (8N1)."""
    bit_width, high, low = 4, 5.5, 11.5
    x = 26
    line = f"M0 0L5.5 {high}H{x}"
    for character in text:
        bits = [0] + [ord(character) >> i & 1 for i in range(8)] + [1]
        for bit in bits:
            x += bit_width
            line += f"V{high if bit else low}H{x}"
    save("serial", x + 32, 14, path(f"{line}H{x + 26}l5.5 -5.5", "opacity='.45'"))


def pole_zero():
    """The filter's pair of poles against the unit circle, for the 404 page."""
    size, unit = 104, 38
    middle = size / 2
    marks = ""
    for side in (-1, 1):
        x = middle + unit * POLE_RADIUS * math.cos(POLE_ANGLE)
        y = middle + side * unit * POLE_RADIUS * math.sin(POLE_ANGLE)
        marks += f"M{num(x - 4)} {num(y - 4)}l8 8m0 -8l-8 8"
    save("pole-zero", size, size,
         path(f"M0 {middle}H{size}M{middle} 0V{size}", "opacity='.3'")
         + f"<circle cx='{middle}' cy='{middle}' r='{unit}' opacity='.6'/>"
         + f"<circle cx='{middle}' cy='{middle}' r='4'/>" + path(marks, "stroke-width='1.6'"))


def unstable():
    """What that filter answers to a click: each sample POLE_RADIUS times the last,
    until it clips."""
    width, height, sample = 900, 160, 4
    middle, limit = height / 2, height / 2 - 2
    points = []
    for i in range(width * 2):
        n = i / 2 / sample
        value = POLE_RADIUS ** n * math.sin(POLE_ANGLE * n)
        points.append((i / 2, middle - max(-limit, min(limit, value))))
    save("unstable", width, height, path(polyline(points), "opacity='.6' stroke-linejoin='round'"))


# ---------------------------------------------------------------------------
# The strip under a listing page's photo, one per department
# ---------------------------------------------------------------------------

STRIP_WIDTH, STRIP_HEIGHT = 900, 26


def spectrum():
    """Development: an analyzer on the sawtooth.
    20 Hz to 20 kHz on a log axis, 66 dB tall, with ticks at 100, 1k and 10k."""
    floor = -66
    bars = ""
    step = 4
    for x in range(0, STRIP_WIDTH, step):
        low = 20 * 1000 ** (x / STRIP_WIDTH)
        high = 20 * 1000 ** ((x + step) / STRIP_WIDTH)
        level = 0
        for k in range(1, 20000 // SAW_HZ + 1):
            frequency = k * SAW_HZ
            ratio = frequency / CUTOFF_HZ
            gain = 1 / math.sqrt((1 - ratio ** 2) ** 2 + (ratio / RESONANCE) ** 2)
            # A window smears each harmonic over a few bins, wider in the bass
            # because the bins there are narrower than the window.
            distance = max(low - frequency, frequency - high, 0) / 9
            level += (gain / k * math.exp(-distance ** 2 / 2)) ** 2
        decibels = 10 * math.log10(level + 1e-12)
        tall = max(1, (decibels - floor) / -floor * (STRIP_HEIGHT - 4))
        bars += f"M{x + 1} {STRIP_HEIGHT - 3}v-{num(min(tall, STRIP_HEIGHT - 3))}"
    ticks = "".join(f"M{num(STRIP_WIDTH * math.log10(f / 20) / 3)} {STRIP_HEIGHT - 3}v3" for f in (100, 1000, 10000))
    save("spectrum", STRIP_WIDTH, STRIP_HEIGHT, path(bars, "stroke-width='2' opacity='.42'") + path(ticks, "opacity='.7'"))


def mirrored(position, start, length, index):
    """Where a wall-to-wall mirror puts a point, `index` rooms away."""
    inside = position - start
    return start + index * length + (inside if index % 2 == 0 else length - inside)


def impulse_response():
    """Games: when each echo in that room arrives and how loud it is, from the
    mirror images of the source."""
    left, top, right, bottom = ROOM
    direct = math.dist(SOURCE, LISTENER)
    arrivals = {}
    for i in range(-9, 10):
        for j in range(-9, 10):
            image = (mirrored(SOURCE[0], left, right - left, i), mirrored(SOURCE[1], top, bottom - top, j))
            distance = math.dist(image, LISTENER)
            x = int(20 + (distance - direct) / 5) // 2 * 2
            level = direct / distance * WALL_LEVEL ** (abs(i) + abs(j))
            arrivals[x] = max(arrivals.get(x, 0), level)
    base = STRIP_HEIGHT - 1
    # Echoes under -40 dB sit in the line. Drawn on a dB scale, as ears hear it.
    lines = "".join(
        f"M{x + .5} {base}v-{num((20 * math.log10(level) + 40) / 40 * (STRIP_HEIGHT - 2))}"
        for x, level in sorted(arrivals.items()) if x < STRIP_WIDTH and level > 0.012)
    save("impulse-response", STRIP_WIDTH, STRIP_HEIGHT, path(lines, "opacity='.55'") + path(f"M0 {base}.5H{STRIP_WIDTH}", "opacity='.3'"))


def read_midi(file):
    """The melody in a MIDI file as [(start, length, pitch)] in quarter notes, the
    number of sharps (negative for flats, None if not given) and the length of a
    bar."""
    song = file.read_bytes()
    if song[:4] != b"MThd":
        sys.exit(f"{file} is not a MIDI file.")
    header, _, _, division = struct.unpack(">IHHH", song[4:14])
    if division & 0x8000:
        sys.exit(f"{file} counts time in video frames. Export it with ticks per beat.")

    sharps, bar, melody = None, 4.0, []
    at = 8 + header
    while at + 8 <= len(song):
        kind, size = song[at:at + 4], struct.unpack(">I", song[at + 4:at + 8])[0]
        track, at = song[at + 8:at + 8 + size], at + 8 + size
        if kind != b"MTrk":
            continue
        i = now = status = 0
        started, notes = {}, []

        def variable_length():
            nonlocal i
            value = 0
            while True:
                byte = track[i]
                i += 1
                value = value << 7 | byte & 0x7F
                if byte < 0x80:
                    return value

        while i < len(track):
            now += variable_length()
            if track[i] >= 0x80:
                status = track[i]
                i += 1
            # Otherwise the event has the same status as the one before it.
            if status == 0xFF:
                meta = track[i]
                i += 1
                length = variable_length()
                body = track[i:i + length]
                i += length
                if meta == 0x58:
                    bar = body[0] * 4 / 2 ** body[1]
                elif meta == 0x59:
                    sharps = struct.unpack("b", body[:1])[0] or None
            elif status in (0xF0, 0xF7):
                length = variable_length()
                i += length
            elif status >> 4 in (0xC, 0xD):
                i += 1
            else:
                pitch, velocity = track[i], track[i + 1]
                i += 2
                if status >> 4 == 9 and velocity:
                    started.setdefault(pitch, now)
                elif status >> 4 in (8, 9) and pitch in started:
                    start = started.pop(pitch)
                    notes.append((start / division, (now - start) / division, pitch))
        if notes and not melody:
            melody = notes

    if not melody:
        sys.exit(f"{file} has no notes.")
    top = {}
    for start, length, pitch in melody:
        start = round(start * 4) / 4  # to the nearest sixteenth, for played-in notes
        if start not in top or pitch > top[start][1]:
            top[start] = (length, pitch)
    return [(start, *top[start]) for start in sorted(top)], sharps, bar


def sharps_of(tonic, minor):
    """Sharps in a key's signature, negative for flats. Tonic counts up from C."""
    major = (tonic + 3) % 12 if minor else tonic
    fifths = major * 7 % 12
    return fifths if fifths <= 6 else fifths - 12


def named_key(name):
    """The sharps of a key written as "F# minor"."""
    try:
        note, mode = name.split()
        tonic = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[note[0].upper()]
        tonic += {"": 0, "#": 1, "b": -1}[note[1:]]
        return sharps_of(tonic % 12, {"major": False, "minor": True}[mode.lower()])
    except (KeyError, ValueError):
        sys.exit(f'MELODY_KEY is "{name}". Write it like "D major", "F# minor" or "auto".')


def inferred_key(melody):
    """The key whose signature leaves the fewest notes needing an accidental. Ties go
    to Krumhansl and Schmuckler's method: how long each pitch class sounds, matched
    against how well listeners say each fits a key. A major key and its relative
    minor look the same here."""
    profiles = (
        (False, (6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88)),
        (True, (6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17)))
    heard = [0.0] * 12
    for _, beats, pitch in melody:
        heard[pitch % 12] += beats

    def correlation(first, second):
        first_mean, second_mean = sum(first) / 12, sum(second) / 12
        first, second = [v - first_mean for v in first], [v - second_mean for v in second]
        size = math.sqrt(sum(v * v for v in first) * sum(v * v for v in second))
        return sum(a * b for a, b in zip(first, second)) / size if size else 0

    def outside(tonic, minor):
        major = tonic + 3 if minor else tonic
        return sum(heard[(major + i) % 12] for i in (1, 3, 6, 8, 10))

    _, _, tonic, minor = max(
        (-outside(tonic, minor), correlation([heard[(tonic + i) % 12] for i in range(12)], profile), tonic, minor)
        for minor, profile in profiles for tonic in range(12))
    return sharps_of(tonic, minor)


def spell(pitch, sharps):
    """A MIDI pitch as its line or space (0 is C-1, 7 per octave) and the
    accidental to draw, if the key doesn't have it already."""
    order = "FCGDAEB"
    in_key = {letter: 0 for letter in order}
    for letter in order[:sharps] if sharps >= 0 else order[sharps:]:
        in_key[letter] = 1 if sharps > 0 else -1
    naturals = dict(zip("CDEFGAB", (0, 2, 4, 5, 7, 9, 11)))
    # First as the key spells it, then as a white key, then sharp or flat.
    for shift in (None, 0, 1 if sharps >= 0 else -1):
        for index, (letter, natural) in enumerate(naturals.items()):
            alter = in_key[letter] if shift is None else shift
            if (natural + alter - pitch) % 12 == 0:
                octave = (pitch - natural - alter) // 12
                return octave * 7 + index, None if shift is None else alter


def accidental(x, y, alter):
    """A small sharp, flat or natural, centered on a note's line or space."""
    x, y = num(x), num(y)
    return {
        1: f"M{x} {y}m-1 -4v8m2.5 -8.5v8m-4 -4.2l5.5 -1.5m-5.5 4.2l5.5 -1.5",
        -1: f"M{x} {y}m-1.5 -5v7l3 -2.2v-1.8l-3 1",
        0: f"M{x} {y}m-1.5 -4.5v6l3 -1m0 3v-6l-3 1",
    }[alter]


# Lengths as written: quarter notes, then flags, then whether it has a dot.
WRITTEN = ((.25, 2, False), (.5, 1, False), (.75, 1, True), (1, 0, False),
           (1.5, 0, True), (2, 0, False), (3, 0, True), (4, 0, False))
STEM = 1.6  # from the middle of a head to its stem


def as_written(length, room):
    """How to write a note: (quarter notes, flags, dotted, staccato). `room` is the
    time until the next one."""
    fitting = [w for w in WRITTEN if w[0] <= max(room, 0.25)]
    beats, flags, dotted = next((w for w in fitting if w[0] >= length - 0.06), fitting[-1])
    return beats, flags, dotted, length <= beats * 0.7


def rests_between(start, stop, bar):
    """The rests that fill a gap as [(start, quarter notes)]. Each ends on a beat or
    sooner, except for half and whole ones."""
    rests = []
    while stop - start > 0.2:
        in_bar, to_beat = start % bar, 1 - start % 1
        if in_bar == 0 and stop - start >= bar:
            beats, takes = 4, bar  # an empty bar has a whole rest in any meter
        elif start % 2 == 0 and stop - start >= 2 and in_bar + 2 <= bar:
            beats = takes = 2
        else:
            beats = takes = next(b for b in (1, .5, .25) if b <= min(to_beat, stop - start) + 0.01 and start % b == 0)
        rests.append((start, beats))
        start += takes
    return rests


def rest(x, middle, beats):
    """A rest as (thin lines, filled shapes). A half or whole one is a pad on its
    line as it is, and a quarter was always nearly a resistor."""
    if beats >= 2:
        return "", f"<rect x='{num(x - 3)}' y='{num(middle - 2 if beats == 2 else middle - 4)}' width='6' height='2'/>"
    if beats == 1:
        return f"M{num(x - 1.5)} {num(middle - 6)}l3 3l-3 3l3 3l-3 3", ""
    lines, dots = f"M{num(x + 2)} {num(middle - 4)}V{num(middle + 1)}l-2 2V{num(middle + 6)}", ""
    for i in range(1 if beats == .5 else 2):
        y = middle - 4 + 3.5 * i
        lines += f"M{num(x - 2)} {num(y)}H{num(x + 2)}"
        dots += f"<circle cx='{num(x - 2)}' cy='{num(y)}' r='.7'/>"
    return lines, dots


def beamed(notes, bar):
    """Notes grouped as they share a beam: those shorter than a quarter in the same
    beat, across the rests between them. Everything else is a group of its own."""
    beat = 1.5 if bar in (4.5, 6) else 1  # 9/8 and 12/8 count in dotted quarters
    groups = []
    for note in notes:
        last = groups[-1][-1] if groups else None
        joined = (last and note["flags"] and last["flags"] and last["bar"] == note["bar"]
                  and note["start"] % bar // beat == last["start"] % bar // beat)
        groups[-1].append(note) if joined else groups.append([note])
    return groups


def stems_and_beams(group, middle):
    """The stems of a group with their beams, level and with the corners cut like
    traces, or with flags if it is one note. Leaves in each note which way its stem
    goes and where it ends."""
    if group[0]["written"] >= 4:
        group[0]["up"] = True  # as if, for the staccato dot
        return ""
    farthest = max((note["step"] - 4 for note in group), key=abs)
    up = farthest < 0  # toward the staff's middle
    side = 1 if up else -1  # the stem's side of the head, and which way is back from its end
    level = (min if up else max)(note["y"] for note in group) - 11 * side
    if any(after["start"] - note["start"] > note["written"] + 0.01 for note, after in zip(group, group[1:])):
        level = (min if up else max)(level, middle - 9.5 * side)  # clear of the rests in it
    for note in group:
        note["up"], note["end"] = up, level
    first, last = group[0], group[-1]
    stem = {id(note): note["x"] + STEM * side for note in group}

    if len(group) == 1:
        x = stem[id(first)]
        lines = f"M{num(x)} {num(first['y'])}V{num(level)}"
        for flag in range(first["flags"]):  # leaves the stem, and the last runs on beside it
            lines += f"M{num(x)} {num(level + 3.5 * side * flag)}l3 {3 * side}"
        if first["flags"]:
            lines += f"v{num(3 * side)}"
        return lines

    corner = 2 * side
    left, right = stem[id(first)], stem[id(last)]
    lines = (f"M{num(left)} {num(first['y'])}V{num(level + corner)}L{num(left + 2)} {num(level)}"
             f"H{num(right - 2)}L{num(right)} {num(level + corner)}V{num(last['y'])}")
    for note in group[1:-1]:
        lines += f"M{num(stem[id(note)])} {num(note['y'])}V{num(level)}"
    # The second beam, for sixteenths. One with no neighbor gets a stub.
    second = level + 2.6 * side
    i = 0
    while i < len(group):
        j = i
        while j < len(group) and group[j]["flags"] >= 2:
            j += 1
        if j > i:
            start, stop = stem[id(group[i])], stem[id(group[j - 1])]
            if j - i == 1:
                start, stop = (start, start + 4) if i == 0 else (stop - 4, stop)
            lines += f"M{num(start)} {num(second)}H{num(stop)}"
        i = max(j, i + 1)
    return lines


def slurs(notes):
    """A trace over (or under, if all stems point up) each run of touching notes."""
    runs = [[]]
    for note in notes:
        if runs[-1] and (note["bar"] != runs[-1][-1]["bar"] or note["start"] - runs[-1][-1]["stop"] > 0.03):
            runs.append([])
        runs[-1].append(note)
    lines = ""
    for run in (run for run in runs if len(run) > 1):
        over = not all(note["up"] for note in run)
        away = -1 if over else 1
        # The outside of each note: its stem's end if that points this way.
        outside = [note["end"] - 1 if over and note["up"] and "end" in note
                   else note["y"] + (5.5 if note["staccato"] and note["up"] != over else 2.5) * away for note in run]
        level = (min if over else max)(outside) + 3 * away
        start, stop, y0, y1 = run[0]["x"], run[-1]["x"], outside[0] + away, outside[-1] + away
        reach = (stop - start) * 0.4  # 45 degrees unless there is no room for it
        lines += (f"M{num(start)} {num(y0)}L{num(start + min(abs(level - y0), reach))} {num(level)}"
                  f"H{num(stop - min(abs(level - y1), reach))}L{num(stop)} {num(y1)}")
    return lines


def staff():
    """K Presto: MELODY in treble clef, on five traces from a chip's pads to vias."""
    melody, sharps, bar = read_midi(MELODY)
    if MELODY_KEY != "auto":
        sharps = named_key(MELODY_KEY)
    elif sharps is None:
        sharps = inferred_key(melody)
    amount = abs(sharps)
    print(f"Staff: {len(melody)} notes, key with {amount or 'no'} {'flat' if sharps < 0 else 'sharp'}{'' if amount == 1 else 's'}.")

    gap = 4
    e4 = 5 * 7 + 2  # the bottom line, as spell() counts
    # Moved by whole octaves until its middle is closest to the staff's.
    lines_used = [spell(pitch, sharps)[0] - e4 for _, _, pitch in melody]
    octaves = round((4 - (min(lines_used) + max(lines_used)) / 2) / 7)
    lowest, highest = min(lines_used) + octaves * 7, max(lines_used) + octaves * 7
    # Room over the highest note for its slur and under the lowest for its stem.
    bottom = max(6, highest * gap / 2 - 16 + 8) + 4 * gap + .5
    height = math.ceil(bottom + max(6, 13 - lowest * gap / 2))

    def at(step):
        return bottom - step * gap / 2

    x, thin, shapes = 58, "", ""
    signature = (8, 5, 9, 6, 3, 7, 4) if sharps > 0 else (4, 7, 3, 6, 2, 5, 1)
    for step in signature[:amount]:
        thin += accidental(x, at(step), 1 if sharps > 0 else -1)
        x += 6
    x += 14

    def width(beats):
        return 9 + 26 * math.sqrt(beats)  # long notes get more room, but not in proportion

    # Notes and rests in order, each with its place.
    first_bar = math.floor(melody[0][0] / bar) * bar
    length = max(bar, math.ceil((max(s + n for s, n, _ in melody) - first_bar) / bar - 0.01) * bar)
    notes, bars_drawn = [], 0

    def bar_lines(time):
        nonlocal x, thin, bars_drawn
        while time >= (bars_drawn + 1) * bar:
            bars_drawn += 1
            thin += f"M{num(x)} {at(8)}V{at(0)}"
            x += 14

    def add_rests(start, stop):
        nonlocal x, thin, shapes
        for rest_start, beats in rests_between(start, stop, bar):
            bar_lines(rest_start)
            rest_lines, rest_shapes = rest(x, at(4), beats)
            thin, shapes = thin + rest_lines, shapes + rest_shapes
            x += width(min(beats, bar)) - 4

    for turn in range(MELODY_TIMES):
        offset = turn * length - first_bar
        add_rests(turn * length, melody[0][0] + offset)
        for index, (start, sounding, pitch) in enumerate(melody):
            start += offset
            following = melody[index + 1][0] + offset if index + 1 < len(melody) else (turn + 1) * length
            bar_lines(start)
            line, alter = spell(pitch, sharps)
            step = line - e4 + octaves * 7
            written, flags, dotted, staccato = as_written(sounding, following - start)
            notes.append({"start": start, "stop": start + sounding, "bar": bars_drawn, "x": x, "step": step, "y": at(step),
                          "alter": alter, "written": written, "flags": flags, "dotted": dotted, "staccato": staccato})
            x += width(written)
            add_rests(start + written, following)
    thin += f"M{num(x)} {at(8)}V{at(0)}"

    for group in beamed(notes, bar):
        thin += stems_and_beams(group, at(4))
    if MELODY_SLURS:
        thin += slurs(notes)
    open_heads = ""
    for note in notes:
        note_x, y, step = note["x"], note["y"], note["step"]
        if note["alter"] is not None:
            thin += accidental(note_x - 6, y, note["alter"])
        for ledger in [*range(-2, step - 1, -2), *range(10, step + 1, 2)]:
            thin += f"M{num(note_x - 4)} {num(at(ledger))}h8"
        # A solder dot, or an open via from a half note up.
        if note["written"] >= 2:
            open_heads += f"<circle cx='{num(note_x)}' cy='{num(y)}' r='1.6'/>"
        else:
            shapes += f"<circle cx='{num(note_x)}' cy='{num(y)}' r='2'/>"
        if note["dotted"]:
            shapes += f"<circle cx='{num(note_x + 5)}' cy='{num(y - 1)}' r='.7'/>"
        if note["staccato"]:  # on the head's side, clear of the stem
            shapes += f"<circle cx='{num(note_x)}' cy='{num(y + (4.5 if note['up'] else -4.5))}' r='.7'/>"

    # The staff. Its traces make way for a via, as in the site's original background.
    lines = rings = pads = ""
    for i in range(5):
        y, end = at(2 * i), x + 26 + 9 * i
        pads += f"<rect x='0' y='{num(y - 1)}' width='9' height='2'/>"
        if i == 4:
            rings += f"<circle cx='32' cy='{num(y)}' r='2.6'/>"
            lines += f"M9 {num(y)}H29.4M34.6 {num(y)}H{num(end - 1.6)}"
        else:
            dip = (.4, .8, 1.4, 2.2)[i]
            lines += f"M9 {num(y)}H{num(26 - dip)}L26 {num(y + dip)}H38L{num(38 + dip)} {num(y)}H{num(end - 1.6)}"
        rings += f"<circle cx='{num(end)}' cy='{num(y)}' r='1.6'/>"
    if x + 70 > STRIP_WIDTH:
        print("Staff: the melody is longer than the strip, the end is cut off.")

    if height > 46:
        print(f"Staff: the melody spans many lines. Set the staff's height in _sass/_drawings.scss to {height}px.")

    # One opacity for each group, so nothing is brighter where it overlaps.
    save("staff", STRIP_WIDTH, height,
         f"<g opacity='{num(MELODY_OPACITY * .6)}'>{path(lines)}{rings}<g fill='white' stroke='none'>{pads}</g></g>"
         + f"<g opacity='{MELODY_OPACITY}' stroke-width='.9'>{path(thin)}{open_heads}<g fill='white' stroke='none'>{shapes}</g></g>")


# ---------------------------------------------------------------------------
# Backgrounds, in the size, weight and gray of background.png
# ---------------------------------------------------------------------------

GRAY = "#1a1a1a"


def pad(x, y, width, height):
    return f"<rect x='{x - width / 2}' y='{y - height / 2}' width='{width}' height='{height}' rx='8' fill='{GRAY}' stroke='none'/>"


def via(x, y, radius=24, weight=14):
    return f"<circle cx='{x}' cy='{y}' r='{radius}' stroke-width='{weight}' fill='#000'/>"


def background(name, body):
    save(name, 1440, 1056, f"<g stroke-width='8' stroke-linejoin='round'>{body}</g>", GRAY)


def development_background():
    """A biquad (direct form I) along the top and, off a chip's pins, an 8 point
    FFT of one cycle of a square wave with its result as pads on the left."""
    # Biquad: input and output run along the top, the delays hang between.
    body = path("M0 90H1140M150 90V250M560 250V110M930 90V250M640 250V110")
    body += path("M150 170H560M930 170H640M150 250H560M930 250H640")
    for x in (150, 930):
        body += pad(x, 130, 58, 42) + pad(x, 210, 58, 42)
    body += path("M560 90V250M640 90V250")
    for x in (560, 640):
        for y in (90, 170):
            body += via(x, y) + path(f"M{x - 11} {y}h22M{x} {y - 11}v22", "stroke-width='5'")
    for x, side in ((355, 1), (785, -1)):  # gains, pointing the way the signal goes
        for y in (90, 170, 250):
            body += f"<path d='M{x - 20 * side} {y - 22}l{40 * side} 22l{-40 * side} 22z' fill='#000'/>"

    # Chip and its pins.
    body += path("M1175 0V230H1440", "stroke-width='15'") + f"<circle cx='1242' cy='168' r='32' fill='{GRAY}' stroke='none'/>"
    rows = [640 + 40 * i for i in range(8)]
    pins = [1230 + 28 * i for i in range(8)]
    left, right = 520, 1130
    for y, x in zip(rows, pins):
        bend = x - right - 20  # 45 degrees from the pin's column to its row
        body += pad(x, 279, 18, 58) + path(f"M{x} 308V{y - bend}L{x - bend} {y}H{right}")
    # Butterflies. Decimation in frequency, signal running right to left.
    stage = (right - left) / 3
    for number, span in enumerate((4, 2, 1)):
        start = right - number * stage
        for i, y in enumerate(rows):
            body += path(f"M{num(start)} {y}H{num(start - stage)}", "stroke-width='6'")
            body += path(f"M{num(start - 30)} {y}L{num(start - stage + 40)} {rows[i ^ span]}", "stroke-width='4'")
            body += f"<circle cx='{num(start - stage + 40)}' cy='{y}' r='9' fill='{GRAY}' stroke='none'/>"
    # Results come out in bit-reversed order.
    square = [1, 1, 1, 1, -1, -1, -1, -1]
    for y, bin_number in zip(rows, (0, 4, 2, 6, 1, 5, 3, 7)):
        turns = [2 * math.pi * bin_number * n / 8 for n in range(8)]
        size = math.hypot(sum(s * math.cos(t) for s, t in zip(square, turns)), sum(s * math.sin(t) for s, t in zip(square, turns)))
        length = 14 + size * 55
        body += path(f"M{left} {y}H{num(60 + length)}") + pad(60 + length / 2, y, length, 26)
    background("background-dev", body)


def games_background():
    """A room with a sound's direct path and first echoes, and an attenuation
    curve over distance as audio middleware draws it."""
    left, top, right, bottom = ROOM
    body = path(f"M{left} {bottom - 60}V{top}H{right}V{bottom}H{left + 60}", "stroke-width='15'")
    body += path(f"M{SOURCE[0]} {SOURCE[1]}L{LISTENER[0]} {LISTENER[1]}")
    # An echo's bounce is where the line from the mirrored source meets the wall.
    for wall_x in (left, right):
        image = 2 * wall_x - SOURCE[0]
        part = (wall_x - image) / (LISTENER[0] - image)
        y = SOURCE[1] + part * (LISTENER[1] - SOURCE[1])
        body += path(f"M{SOURCE[0]} {SOURCE[1]}L{wall_x} {num(y)}L{LISTENER[0]} {LISTENER[1]}", "stroke-width='4'")
    for wall_y in (top, bottom):
        image = 2 * wall_y - SOURCE[1]
        part = (wall_y - image) / (LISTENER[1] - image)
        x = SOURCE[0] + part * (LISTENER[0] - SOURCE[0])
        body += path(f"M{SOURCE[0]} {SOURCE[1]}L{num(x)} {wall_y}L{LISTENER[0]} {LISTENER[1]}", "stroke-width='4'")
    # The source is fed from a chip through the doorway in the corner.
    body += path(f"M{SOURCE[0]} {SOURCE[1]}L{left - 40} {SOURCE[1] + 130}V700L{left + 20} 760H1170")
    for i in range(1, 5):
        x, y, bend = 780 + 40 * i, 760 + 40 * i, 123 - 23 * i  # nested, 40 px apart in the slant too
        body += path(f"M1170 {y}H{x + bend}L{x} {y + bend}V1056")
    for i in range(5):
        body += pad(1200, 760 + 40 * i, 58, 27)
    body += path("M1440 720H1245V1056", "stroke-width='15'")
    body += via(*SOURCE) + via(*LISTENER) + f"<circle cx='{LISTENER[0]}' cy='{LISTENER[1]}' r='7' fill='{GRAY}' stroke='none'/>"
    # Full level up to the minimum distance, then 1/distance (6 dB per doubling)
    # until the maximum, where it stops falling.
    x0, y0, y1, nearest, farthest = 70, 930, 660, 120, 480
    body += path(f"M{x0} 610V{y0}H700")
    curve = [(x0 + d, y0 - (y0 - y1) * nearest / d) for d in range(nearest, farthest + 1, 6)]
    body += path(f"M{x0} {y1}H{x0 + nearest}L" + polyline(curve)[1:] + "H700")
    for x, y in ((x0 + nearest, y1), curve[len(curve) // 3], curve[-1]):
        body += pad(round(x), round(y), 26, 26)
    body += path("".join(f"M{x0 + nearest * i} {y0}v18" for i in range(1, 6)), "stroke-width='5'")
    body += path("M0 60H300L420 180H560") + via(584, 180) + path("M0 100H283L403 220V330") + pad(403, 352, 58, 44)
    background("background-games", body)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for count in range(1, 9):
        harmonics(count)
    serial(FOOTER_TEXT)
    pole_zero()
    unstable()
    spectrum()
    impulse_response()
    staff()
    development_background()
    games_background()

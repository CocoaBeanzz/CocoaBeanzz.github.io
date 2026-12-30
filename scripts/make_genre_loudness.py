"""Makes the loudness table in _posts/tools/ How-The-Profiles-Were-Built and the
true peak chart in Kouncil-Codec-By-Platform.

    python scripts/make_genre_loudness.py "C:/path/to/Kouncil/profiles/bundled"

Reads Kouncil's genre profiles and writes

    _data/genre_loudness.yml     one entry per genre, which the table loops over
    docs/assets/images/projects/kouncil/posts/loudness/codec-true-peak-rise.png

Run it again after the profiles change, then compare the numbers in the
articles' text with what this prints, since the text is written by hand.
Needs matplotlib. The profiles are only read.
"""

import json
import statistics
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

SITE = Path(__file__).resolve().parent.parent
DATA_FILE = SITE / "_data" / "genre_loudness.yml"
CHART_FOLDER = SITE / "docs/assets/images/projects/kouncil/posts/loudness"

# The look of the other Kouncil article charts
PAGE, PANEL, GRID = "#0e0e0e", "#1c1c1e", "#3a3a3c"
TEXT, LABEL, DOT = "#f2f2f2", "#b9a9d6", "#a586e0"

STREAMING_LEVEL = -14       # LUFS, Spotify's default playback level
SCATTER_LABELS = {          # genres named in the scatter chart: the text, and its offset in points
    "K-Pop": ("K-Pop", (9, -4)),
    "Brostep / American Dubstep (2010s)": ("Brostep", (6, -18)),
    "Halftime Drum and Bass": ("Halftime Drum and Bass", (-9, -4)),
    "Chicago Footwork / Juke": ("Footwork", (-9, -4)),
    "Progressive House (2000s)": ("Progressive House", (-9, -4)),
    "Punk and Hardcore": ("Punk", (9, -4)),
    "Big Band / Swing": ("Big Band", (-9, -4)),
    "1960s Beach Boys and Surf": ("1960s Surf", (9, -4)),
    "Cool Jazz and Bossa Nova": ("Cool Jazz", (-4, 9)),
}


def read_genres(folder: Path) -> list[dict]:
    genres = []
    for file in folder.glob("*.kprofile"):
        profile = json.loads(file.read_text(encoding="utf-8"))
        # The two benchmarks reuse the genres' tracks.
        if profile["name"].startswith("Benchmark"):
            continue
        metric = profile["metrics"]
        genres.append({
            "name": profile["name"],
            "tracks": profile["n_tracks"],
            "lufs": metric["lufs"]["median"],
            "lufs_low": metric["lufs"]["q1"],
            "lufs_high": metric["lufs"]["q3"],
            "true_peak": metric["true_peak"]["median"],
            "plr": metric["plr"]["median"],
            "codec_rise": metric["codec_worst_tp_delta"]["median"],
            "codec_rise_90": metric["codec_worst_tp_delta"]["p90"],
            "aac_rise": metric["codec_tp_delta"]["median"],
        })
    return sorted(genres, key=lambda genre: genre["lufs"], reverse=True)


def write_data(genres: list[dict]) -> None:
    lines = ["# Written by scripts/make_genre_loudness.py. Loudest genre first, medians unless named otherwise."]
    for genre in genres:
        lines.append(f"- name: {json.dumps(genre['name'], ensure_ascii=False)}")
        lines.append(f"  tracks: {genre['tracks']}")
        # Kept as text, so -8.0 doesn't lose its zero. A rounded -0.0 loses its sign.
        for key in ("lufs", "lufs_low", "lufs_high", "true_peak", "plr", "codec_rise", "codec_rise_90"):
            lines.append(f'  {key}: "{round(genre[key], 1) + 0.0:.1f}"')
    DATA_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


def new_chart(size):
    figure, axes = plt.subplots(figsize=size, facecolor=PAGE)
    axes.set_facecolor(PANEL)
    axes.tick_params(colors=LABEL, labelsize=13, length=0)
    axes.grid(color=GRID, linewidth=0.8)
    axes.set_axisbelow(True)
    for edge in axes.spines.values():
        edge.set_color(GRID)
    return figure, axes


def save(figure, name: str) -> None:
    CHART_FOLDER.mkdir(parents=True, exist_ok=True)
    figure.savefig(CHART_FOLDER / name, dpi=150, facecolor=PAGE, bbox_inches="tight", pad_inches=0.2)
    plt.close(figure)


def draw_codec_rise(genres: list[dict]) -> None:
    figure, axes = new_chart((11, 6.5))
    axes.scatter([g["lufs"] for g in genres], [g["codec_rise"] for g in genres], color=DOT, s=45)
    for genre in genres:
        if genre["name"] in SCATTER_LABELS:
            label, offset = SCATTER_LABELS[genre["name"]]
            axes.annotate(label, (genre["lufs"], genre["codec_rise"]), xytext=offset,
                          textcoords="offset points", ha="right" if offset[0] < 0 else "left",
                          color=TEXT, fontsize=11)
    axes.set_xlim(-21, -5)
    axes.set_ylim(0, 3)
    axes.set_xlabel("Integrated loudness, LUFS", color=LABEL, fontsize=13)
    axes.set_ylabel("True peak rise in the worst codec, dB", color=LABEL, fontsize=13)
    save(figure, "codec-true-peak-rise.png")


def print_facts(genres: list[dict]) -> None:
    def count(test):
        return sum(1 for genre in genres if test(genre))

    louder = [g for g in genres if g["lufs"] > STREAMING_LEVEL]
    quieter = [g for g in genres if g["lufs"] <= STREAMING_LEVEL]
    print(f"{len(genres)} genres, {sum(g['tracks'] for g in genres)} tracks counted per genre")
    print(f"quieter than {STREAMING_LEVEL}: {len(quieter)}")
    print(f"median true peak over -1: {count(lambda g: g['true_peak'] > -1)}, over 0: {count(lambda g: g['true_peak'] > 0)}")
    print(f"PLR {min(g['plr'] for g in genres):.1f} to {max(g['plr'] for g in genres):.1f}")
    print(f"codec rise, median genre: louder {statistics.median(g['codec_rise'] for g in louder):.2f}, "
          f"quieter {statistics.median(g['codec_rise'] for g in quieter):.2f}")
    print(f"codec rise over 1 dB: {count(lambda g: g['codec_rise'] > 1)}, over 2: {count(lambda g: g['codec_rise'] > 2)}")
    print(f"loudest tenth of rises over 2 dB: {count(lambda g: g['codec_rise_90'] > 2)} "
          f"({sum(g['codec_rise_90'] > 2 for g in louder)} of {len(louder)} louder genres)")
    correlation = statistics.correlation([g["lufs"] for g in genres], [g["codec_rise"] for g in genres])
    print(f"correlation of loudness and rise: {correlation:.2f}")


def main() -> None:
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_dir():
        raise SystemExit(__doc__)
    genres = read_genres(Path(sys.argv[1]))
    write_data(genres)
    draw_codec_rise(genres)
    print_facts(genres)


if __name__ == "__main__":
    main()

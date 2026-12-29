"""Makes the small image copies that the site's `thumb` filter asks for.

    1. Build the site or let run_local.bat rebuild it. The build lists every
       copy it wanted and did not find (_plugins/thumbs.rb).
    2. python scripts/make_thumbs.py
    3. Build again to use them, and commit docs/assets/images/thumbs/.

The article editor (_editor/) runs it with a list of its own as an argument.

Needs Pillow (pip install Pillow). Originals are only read. A copy that
already exists is skipped, never replaced.
"""

import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageOps

SITE = Path(__file__).resolve().parent.parent
WANTED_FILE = SITE / ".jekyll-cache" / "thumbs-wanted.txt"
QUALITY = 80  # 0 to 100, both formats. Artifacts are not visible at the sizes shown.

# Some tour photos are over Pillow's default "is this a zip bomb" limit.
Image.MAX_IMAGE_PIXELS = None


def make_copy(line: str) -> int:
    """Makes one copy from a line of the wanted list. Returns bytes written."""
    width, original, copy = line.split("\t")
    target = SITE / copy.lstrip("/")
    if target.exists():
        return 0

    with Image.open(SITE / original.lstrip("/")) as image:
        # Phone photos store their rotation as metadata, which is lost on save.
        image = ImageOps.exif_transpose(image)
        # The site is dark, so see-through areas become black where the
        # format has no transparency.
        if target.suffix == ".jpg":
            flat = Image.new("RGB", image.size)
            image = image.convert("RGBA")
            flat.paste(image, mask=image.getchannel("A"))
            image = flat
        else:
            image = image.convert("RGBA" if image.has_transparency_data else "RGB")
        # thumbnail() keeps the proportions and never enlarges.
        image.thumbnail((int(width), 100_000), Image.LANCZOS)

        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target, quality=QUALITY)
    return target.stat().st_size


def main() -> None:
    wanted_file = Path(sys.argv[1]) if len(sys.argv) > 1 else WANTED_FILE
    if not wanted_file.exists():
        raise SystemExit("Build the site first. The build writes the list of images to shrink.")
    lines = wanted_file.read_text(encoding="utf-8").splitlines()
    # Four at a time: a few originals are 6000 px wide and use a lot of memory.
    with ThreadPoolExecutor(max_workers=4) as pool:
        written = list(pool.map(make_copy, lines))
    made = [size for size in written if size]
    print(f"{len(made)} copies made, {sum(made) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()

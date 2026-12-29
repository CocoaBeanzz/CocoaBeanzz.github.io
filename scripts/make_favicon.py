"""Makes the browser tab icon from the K of the KAUD.IO logo.

    python scripts/make_favicon.py path/to/logo.png

The PNG is the 2000 px export of the profile picture. Needs Pillow. Writes
docs/assets/images/site/favicon-k.ico, with each size drawn for itself: the K's
thin arm is about a third of a pixel at 16 px, so smaller sizes get thicker lines.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "docs/assets/images/site/favicon-k.ico"
K_BOX = (30, 825, 370, 1174)  # the K in the picture, without the A's foot
WHITE = 205  # the K is pure white, what is behind it darker
CANVAS = 1024

# Icon size, how many canvas px to grow the K's lines by, its height on the canvas.
SIZES = [(16, 37, 800), (24, 27, 760), (32, 21, 740), (48, 13, 720), (64, 9, 700), (128, 1, 680), (256, 1, 680)]


def draw_icon(letter, size, grow, height):
    icon = Image.new("RGBA", (CANVAS, CANVAS))
    # The site's own corner cut, top right and bottom left.
    cut, end = 210, CANVAS - 1
    tile = [(0, 0), (end - cut, 0), (end, cut), (end, end), (cut, end), (0, end - cut)]
    ImageDraw.Draw(icon).polygon(tile, fill="black")

    inner = height - grow
    k = letter.resize((round(inner * letter.width / letter.height), inner), Image.LANCZOS)
    mask = Image.new("L", icon.size)
    mask.paste(k, ((CANVAS - k.width) // 2, (CANVAS - k.height) // 2))
    if grow > 1:
        mask = mask.filter(ImageFilter.MaxFilter(grow))
    icon.paste("white", mask=mask)
    return icon.resize((size, size), Image.BOX)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    picture = Image.open(sys.argv[1]).convert("L")
    if picture.size != (2000, 2000):
        sys.exit(f"Expected a 2000 x 2000 picture, this one is {picture.width} x {picture.height}.")
    letter = picture.crop(K_BOX).point(lambda value: 255 if value > WHITE else 0)
    icons = [draw_icon(letter, *row) for row in SIZES]
    icons[-1].save(OUT, sizes=[icon.size for icon in icons], append_images=icons[:-1])


if __name__ == "__main__":
    main()

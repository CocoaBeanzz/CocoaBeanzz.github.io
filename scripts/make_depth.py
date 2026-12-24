"""Makes the depth map that gives a banner photo its parallax.

    python scripts/make_depth.py docs/assets/images/projects/x/1.jpg [more ...]

The map goes to docs/assets/images/depth/, at the same path with .png added.
Commit it. From then on the photo drifts slowly wherever it is a
landing hero or a project's banner. Delete the map to make it still again.

For photos and 3D scenes. Not for plugin windows or other flat pictures, which
bend. Without a map they pan on the landings instead.

Needs Pillow and Node 22 or later. The first run downloads the depth model's
npm package. Originals are only read, and a map that exists is skipped.
"""

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageOps

SITE = Path(__file__).resolve().parent.parent
IMAGES = SITE / "docs" / "assets" / "images"
MODEL_PACKAGE = "img-auto-parallax-build@0.3.3"
LONG_SIDE = 1200  # pixels handed to the model. It works at about 500, more is wasted.

Image.MAX_IMAGE_PIXELS = None  # some tour photos are over Pillow's default limit


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    npx = shutil.which("npx")
    if not npx:
        sys.exit("Node is not installed (npx was not found).")

    with tempfile.TemporaryDirectory() as folder:
        targets = {}  # name of the working copy: where its map goes
        for argument in sys.argv[1:]:
            photo = (SITE / argument.lstrip("/")).resolve()
            target = IMAGES / "depth" / photo.relative_to(IMAGES)
            target = target.with_name(target.name + ".png")
            if target.exists():
                print("already there:", target.relative_to(SITE))
                continue
            copy = Path(folder) / f"{len(targets)}.jpg"
            with Image.open(photo) as original:
                small = ImageOps.exif_transpose(original).convert("RGB")
                small.thumbnail((LONG_SIDE, LONG_SIDE))
                small.save(copy, quality=90)
            targets[copy.stem] = target
        if not targets:
            return

        subprocess.run([npx, "--yes", MODEL_PACKAGE, "precompute", "*.jpg"], cwd=folder, check=True)
        for stem, target in targets.items():
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(Path(folder) / f"{stem}.depth.png", target)
            print("made:", target.relative_to(SITE))


if __name__ == "__main__":
    main()

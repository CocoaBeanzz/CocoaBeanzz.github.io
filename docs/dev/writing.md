# Writing posts and project pages

Copy a starter, fill in the top, paste things in order. No HTML needed.

| For | Copy | To |
|---|---|---|
| a post | `docs/dev/starters/post.md` | `_posts/<department>/YYYY-MM-DD-Title.md` |
| a project or game | `docs/dev/starters/project.md` | `_projects/<department>/(YYMM) Name.md` |
| a music release | `docs/dev/starters/release.md` | `_projects/kpresto/` or `_projects/cocoabeanz/releases/`, `(YYMM) Name.md` |

After adding pictures run `python scripts/make_thumbs.py`, which makes the small copies pages load. Put originals in at any size. Pages get the small copy, and a click on a picture opens the original.

## Paste it on its own line

Leave an empty line above and below.

| Paste | Get |
|---|---|
| a YouTube link | the video |
| a SoundCloud track or set link | the player |
| a Steam store link | the Steam widget |
| `/docs/assets/.../clip.mp4` | the video file |
| `/docs/assets/.../paper.pdf`, `.cpp`, `.py`, ... | the document, or the code with a function index |
| `![what it shows](/docs/assets/.../a.png)` | a picture |
| `![what it shows](/docs/assets/.../a.png "Caption")` | a picture with a caption |
| two or more of those on consecutive lines | the pictures side by side |
| a game's description from its Steam page, as HTML inside `<div class="row"><div class="col">` ... `</div></div>` | a row per heading, each clip beside its text |

A link inside a sentence, or one with its own words, stays a link.

## Marks

- `## Heading` starts a section. Three or more give the page its contents bar.
- `{: .note}` on the line under a paragraph sets that paragraph apart.
- Code goes between ` ```python ` and ` ``` `. Name the language, or it stays uncolored. Line numbers and the copy button come by themselves.
- Equations go between `$$` and `$$`, with `math: true` at the top of the file.

## Parts

Text beside a picture (`flip="true"` swaps sides, `video="ID"` takes a video):

    {% capture text %}
    Some **markdown**.
    {% endcapture %}
    {% include elements/beside.html image="/docs/assets/images/projects/wally/wally-on-5.jpg" text=text %}

Every picture in a folder, as a strip to scroll through:

    {% include elements/gallery.html folder="/docs/assets/images/projects/fish" %}

A whole project or release inside a post:

    {% include elements/project.html name="Rave Wizards" %}
    {% include elements/release.html name="FROGBONES" %}

## Pictures of a project

- `image` is its key art. Tiles, posts and link previews use it.
- `banner` is a wide screenshot, 16:9 or close. The large showcase on the landings, the Showcase and Portfolio tabs and the top of the project's own page use it. Leave it out and `image` is shown there whole, never cropped.

After adding images, run `python scripts/make_thumbs.py` and build once more. For parallax on the banner of a 3D game or a photo, also run `python scripts/make_depth.py <banner image>`.

## What the page adds by itself

- Post: cover, title, date, read time, project link, tags, older and newer posts, related posts.
- Project: cover or logo, genre, date, role, tools, buttons, Steam widget, its blog posts, the projects before and after.

A contents list, header or Blog Posts section written into a page by hand is kept as it is and not added twice.

The shorthands are in `_plugins/article.rb`, the project header in `_includes/projects/header.html`.

# Writing posts and project pages

Copy a starter, fill in the top, paste things in order. No HTML needed.

| For | Copy | To |
|---|---|---|
| a post | `docs/dev/starters/post.md` | `_posts/<department>/YYYY-MM-DD-Title.md` |
| a project or game | `docs/dev/starters/project.md` | `_projects/<department>/(YYMM) Name.md` |
| a music release | `docs/dev/starters/release.md` | `_projects/kpresto/` or `_projects/cocoabeanz/releases/`, `(YYMM) Name.md` |

After adding pictures run `python scripts/make_thumbs.py`, which makes the small copies pages load. Put originals in at any size. Pages get the small copy, and a click on a picture opens the original.

## Dates

`date`, `updated` and `released` take as much as you want shown.

| Write | Shown |
|---|---|
| `date: 2021-07-15` | 15 July 2021 |
| `date: 2021-07` | July 2021 |
| `date: 2021` | 2021 |

Without a day it sorts as the first of the month, without a month as January 1. A post's file name still needs a full date, so use `01` there. The file name's date is only shown when the post has no `date`. Shows need their day, for the tour lists. Code in `_plugins/partial_dates.rb`.

## Writing on a phone

Double-click `_editor/run_editor.bat` and leave its window open. The editor is at `http://localhost:4100/write/` on the PC, and at the PC's Tailscale address with `:8080/write/` on the phone.

- `/write/` starts a new post as a draft and lists drafts and the articles changed last. The rest of the site is there too.
- With **Edit** on, tap any part of an article to change its Markdown. The page follows while you type. An empty line starts a new paragraph. Deleting all of the text removes the part.
- **Picture** adds photos from the phone where the cursor is, several at once side by side. Type what it shows between the `[` and `]`. In Details it sets the cover. The photos go to `docs/assets/images/posts/<article>/`, at most 2560 px wide or tall and without the place they were taken, and their small copies are made when you save. A photo you add and then cancel stays in that folder.
- **Details** is the top of the file: title, tags, description, picture. A new post has `published: false` there. Delete that line when it is finished.
- **Source** is the whole file, with a list of earlier versions to go back to.
- Unsaved text stays on the phone if the connection drops or the tab closes.

Saving changes the file on the PC and nothing else. Commit and push as usual. Every save keeps the version before it in `.article-backups/`, which is not in git.

The buttons over the text are the list at the top of `_editor/editor.js`. The port and what a new post starts with are at the top of `_editor/server.rb`. After changing the editor, run `bundle exec ruby _editor/test.rb`, which tries it on every article without changing any.

## Paste it on its own line

Leave an empty line above and below.

| Paste | Get |
|---|---|
| a YouTube link | the video |
| a SoundCloud track or set link, or its embed code | the player |
| a Steam store link | the Steam widget |
| `/docs/assets/.../clip.mp4` | the video file, with controls |
| `/docs/assets/.../paper.pdf`, `.cpp`, `.py`, ... | the document, or the code with a function index |
| `![what it shows](/docs/assets/.../a.png)` | a picture |
| `![what it shows](/docs/assets/.../a.png "Caption")` | a picture with a caption |
| `![what it shows](/docs/assets/.../clip.mp4 "Caption")` | a silent clip that plays by itself while in view and repeats, like a GIF but sharper and smaller. A click pauses it |
| two or more of those on consecutive lines | the pictures side by side |
| `![Name](/docs/assets/audio/.../a.mp3)` | a short sound with its name and waveform. Several on consecutive lines are for comparing: they share one scale for time and level. Give the last one a `"Caption"` |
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

## A project that isn't out yet

Put `in_development: true` at the top of its file. Its tiles, showcase picture and posts get an "In development" tag, and its page a notice in place of the date. Delete the line when it is released.

## The melody and other signal drawings

The staff under the photo on K Presto pages plays a MIDI file. To change it:

1. Export a melody from a DAW over `scripts/traces/melody.mid`, one line of notes on a treble staff.
2. Run `python scripts/make_traces.py`.

It moves by octaves to fit the staff. The time signature comes from the file, and so does the key, or the script works the key out from the notes. The settings at the top of the script override the key (`MELODY_KEY = "D major"`) and set how bright it is, how often it repeats and whether it has slurs. Notes that touch in the DAW get a slur. Notes cut short of the sixteenth grid get a staccato dot. Other gaps become rests.

The other drawings have settings in the same place: the footer's text, the spectrum's sawtooth and filter, the room on Games, the 404 page's filter. `_sass/_drawings.scss` says where each one goes.

## What the page adds by itself

- Post: cover, title, date, read time, project link, tags, older and newer posts, related posts.
- Project: cover or logo, genre, date, role, tools, buttons, Steam widget, its blog posts, the projects before and after.

A contents list, header or Blog Posts section written into a page by hand is kept as it is and not added twice.

The shorthands are in `_plugins/article.rb`, the project header in `_includes/projects/header.html`.

## Search results

Three lines at the top of a file decide how a page looks in Google.

| Line | What it is |
|---|---|
| `description` | the sentence under the title, up to 160 characters. Tiles show it too |
| `seo_title` | the title in Google and the browser tab, up to about 60 characters. The page keeps its own |
| `seo_description` | the sentence in Google when the tile should say something else |

For `seo_title`, write what somebody would type who has never heard of the project. "Kouncil: Where the Thresholds Come From" is a good title for a reader who is already here, and "Mastering Rules of Thumb vs. 2,499 Released Masters" is one that a stranger can find.

- Put the subject first and leave the project's name for the end, or out.
- One page per question. Two articles about the same thing compete with each other.
- Link the article to one or two related ones in a sentence, with words that say what is there.
- Describe pictures between the `[` and `]`. Image search reads that.
- Never rename or delete a published file without adding its old address to `legacy_redirects` in `_config.yml`.
- Run `scripts/check_seo.bat` before publishing.

Releases and shows can go without any of these. They get theirs from their date, links and venue. The rest is in `build_info.md` under "Search engines".

# Site design notes

How the site is put together. Writing a post or project: `docs/dev/writing.md`.

## Building blocks

| Piece | Where | Used for |
|---|---|---|
| `--serif`, `--sans`, `--mono` | `_sass/_fonts.scss` | Kouncil's faces. Liberation Serif for titles and names, DINish for text and controls, Iosevka Term for dates and numbers |
| `--line-strong`, `--accent-text` | `_sass/_base.scss` | outlines, links and lit traces |
| `strip`, `quiet-scrollbar` | `_sass/_variables.scss` | rows that scroll without a bar, boxes whose bar shows only when pointed at |
| navbar | `_includes/navbar.html`, `_sass/_navbar.scss` | logo and site map first, then a slash, the department and its tabs. Its foot steps up at 45 degrees (`--step`) and the page shows in the notch |
| dial | `_sass/_deck.scss` `.deck-dial`, `assets/js/deck.js` | one tick per release, turning with the cover flow |
| leader | `_sass/_deck.scss` `.deck-thumbs` | a line from a picture to what it belongs to |
| line down the page | `_sass/_base.scss` | headings, blog years and an article's contents branch off it, and it lights up with the scroll |
| hero | `_sass/_landing.scss` | landings, and project pages with a `banner` |
| banner depth | `_plugins/depth.rb`, `assets/js/banner-depth.js` | the parallax on heroes that have a depth map |
| contents rail | `_sass/_markdown.scss`, `assets/js/contents.js` | an article's sections beside the text, sized so the whole list is in view |
| `corner-brackets`, `$branch` | `_sass/_variables.scss` | the frame that means "selected", two of its corners cut and traced like `angular-frame`. A branch off a line |
| deck | `_sass/_deck.scss`, `assets/js/deck.js` | `projects/cover-flow.html` (releases), `projects/showcase.html` (projects) |
| post entries | `_sass/_tiles.scss` `.post-entries` | blog listing, posts on a landing |
| arrangement | `about/timeline.html`, `assets/js/arrangement.js` | roles over the years, from `_data/timeline.yml` |
| release page | `_layouts/release.html`, `elements/release-links.html` | cover, title, Play and links in one header. Play opens the video under it |
| picture shapes in post lists | `ratio` filter in `_plugins/thumbs.rb`, `--ratio` in `_sass/_tiles.scss` | each picture gets a box of its own shape before it loads, so nothing is cropped and nothing jumps |
| Steam descriptions | `steam_rows` in `_plugins/article.rb`, `.steam-row` in `_sass/_markdown.scss` | clips alternate sides, joined to their text by the `leader-line` mixin |
| heading lines | `.section-heading` in `_sass/_base.scss` | from the end of the text to the edge of the column |
| release titles | `--letters` in `_layouts/release.html` | sized so the longest line fills the width beside the cover |
| 404 | `_sass/_404.scss` | a trace that never meets |
| fine marks | `_sass/_detail.scss` | trim marks on pictures, scales, terminals, bright corners on outlined buttons, list branches, form fields, footer contacts. Paint only, so it can be edited or dropped without moving anything |
| long titles | `is-long` in `blog/post-header.html` and `projects/header.html` | over 27 characters, set smaller |
| cut corners | `cut-corner` mixin, `_sass/_variables.scss` | filled buttons only. Outlined ones stay square |
| in development | `in_development: true` in a project, `_includes/elements/in-development.html`, `_sass/_status.scss` | a flag, a frame with gaps, and over a third of the picture missing in blocks from the top right, with a few floating out of place. `$damage` is a map of the picture to edit, one character per block. The project's page has a notice |
| signal drawings | `_sass/_drawings.scss`, `scripts/make_traces.py` | lines that are real signals: spectrum, impulse response, staff, harmonics, serial data, the 404's filter, two backgrounds. The script computes them. The staff reads `scripts/traces/melody.mid`, see writing.md |
| tab icon | `scripts/make_favicon.py` | the logo's K, each size drawn for itself |
| short sounds | `sounds` in `_plugins/article.rb`, `assets/js/sounds.js`, `_sass/_sounds.scss` | rows with a name and a waveform, for clips of a few seconds. One plays at a time. Without the script they have the browser's controls |
| player | `_includes/elements/soundcloud.html`, `assets/js/player.js`, `_sass/_player.scss` | every SoundCloud track and set. Our panel over SoundCloud's hidden player, which takes over if ours can't work. Pasted embed codes become it at build time (`_plugins/article.rb`) |
| release stage | `_includes/elements/release-stage.html`, `assets/js/player-art.js` | release pages and release posts. The cover leads and Play stays quiet. The frame lights as far as the track has played, and strips of the cover slip on rises in its waveform. A release without `soundcloud` opens its YouTube video |
| `angular-frame` | `_sass/_variables.scss` | a cut-corner outline with circuit traces along parts of it. In development and the player use it. The cover's own version is `_includes/elements/art-frame.html` |
| quotes | `blockquote` in `_sass/_markdown.scss` (text, spacing), `_sass/_detail.scss` (frame, bar) | takeaways, larger than the text, in an `angular-frame` with a white bar. One inside another gets a plain line |
| second traces | `_sass/_traces.scss`, `line-art` in `_sass/_variables.scss` | short lines beside the bends in the navbar, heroes, listing headers, the About portrait, the hub's seams and the footer. Heading lines have theirs in `_sass/_detail.scss`. Never across text |
| tour map | `_plugins/tour_route.rb`, `_data/cities.yml` | Shows page and tour posts |
| site map | `_includes/site-map.html`, `_sass/_nav-map.scss` | the Site map button |

What a landing shows follows from what the department has (`_includes/projects/features.html`): releases get the cover flow, other projects the showcase. `landing: shop` in `_data/sections.yml` gives a storefront instead.

## After adding images

Build the site once, then run `python scripts/make_thumbs.py` and commit `docs/assets/images/thumbs/`. Until then the page uses the full-size image.

## A landing's banners

Under `hero` in `_data/sections.yml`, first one first. Each has an `image`, and can have a `position` (which part stays in view), a `link` and a `caption`. A small label shows the linked page's title and goes there. Pointing at the label pauses the slideshow and adds the `caption`, or without one the page's description. The first image is also the department's panel on the hub.

## Parallax on a banner

`python scripts/make_depth.py <photo>` makes its depth map in `docs/assets/images/depth/`. Commit the map and the photo moves wherever it is a hero. Delete the map and it pans flat on a landing (`hero-pan` in `_sass/_landing.scss`) and is still on a project page. How far it moves is `STRENGTH` in `assets/js/banner-depth.js`. Without WebGL, or with reduced motion on, visitors see the plain photo.

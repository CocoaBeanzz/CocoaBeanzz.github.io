
# How the site is organized

One Jekyll build, five departments: `dev`, `tools`, `games`, `kpresto`,
`cocoabeanz`. A department is a folder name. Whatever folder a file is in
decides which department site it shows up on.

`music` is not a department with content. It is a branching page, like
kaud.io itself, that leads to `kpresto` and `cocoabeanz`. That relationship
is the `parent: music` line on those two in `_data/sections.yml`.

| To add a...        | Put a file in...             | It appears at...                       |
|--------------------|------------------------------|----------------------------------------|
| project / product  | `_projects/<department>/`    | `/<department>/projects/<file-name>`   |
| blog post          | `_posts/<department>/`       | `/<department>/blog/<title>`           |
| show               | `_posts/kpresto/`, tag `Shows` | K Presto Shows tab                   |
| navbar tab         | `pages/<department>/`        | set `title`, `weight` and `permalink`  |

To move something to another
department, move the file.

To show a project or post in more than one department, keep it in its home
folder and add the others to its front matter:

```yaml
also_in: [dev]
```

It then appears in those departments' listings, landing features, highlights
and tag pages too. It still has one page, at its home department's address.

- Department names, hub hero images and accent colors: `_data/sections.yml`
- A department landing features its projects tagged `Highlight` as large
  rows (all of its projects if none are tagged) and its four newest posts
  tagged `Highlight`
- The folder-to-department wiring: "Departments" block in `_config.yml`
- Search the repo for `PLACEHOLDER` to find copy and images still to be filled in

# Building blocks for project pages and posts

| To add...                        | Write                                                                 |
|----------------------------------|-----------------------------------------------------------------------|
| a YouTube video                  | `{% include elements/video.html id="VIDEO_ID" %}`                     |
| two videos side by side          | wrap the includes in `<div class="media-grid">`                       |
| an image gallery                 | `{% capture carousel_images %}` one path per line, then `{% include elements/carousel.html %}` |
| the "on this page" bar           | `{% capture list_items %}` one heading per line, then `{% include elements/list.html type="toc" %}` |
| a row of link buttons            | `<div class="link-buttons" markdown="1">` with one `[Label](url)` per line |
| posts about a project            | `{% include blog/tagged-posts.html name="Project Name" %}`            |
| a release                        | copy a file that has `layout: release` (`_projects/kpresto/` or `_projects/cocoabeanz/releases/`). Front matter holds the links and the `youtube:` or `soundcloud:` player, the body is the lyrics |
| a whole project inside a post    | `{% include elements/project.html name="Project Name" %}`             |
| a release inside a post          | `{% include elements/release.html name="Release Name" %}`             |
| a Steam store widget             | `{% include elements/steam-widget.html id="APP_ID" %}`                |

The top of a project page (title, genre, buttons, cover) comes from its front
matter. Start from `docs/dev/starters/project.md`. More in `docs/dev/writing.md`.

# About pages

`pages/dev/about.md` is the reference. It is three blocks (intro with
portrait, skills, timeline), each explained in a comment at the top of the
file. Copy it into another department's folder, change the permalink, and
keep the blocks that apply.

# Running locally

`run_local.bat`, then http://localhost:4000. Departments are at `/dev/`,
`/tools/`, `/games/`, `/kpresto/`, `/cocoabeanz/`, and the Music branching
page is at `/music/`.

Restart it after changing `_config.yml` or anything in `_plugins/`. A running
server does not pick those up.

# When builds get slow

Run `profile.bat`. It builds the site once and prints how long every
template, include and page took, slowest first. It builds to a temp folder,
so it can run while the local server is up.

# Subdomains

`cloudflare/section-proxy/` is a Cloudflare Worker that serves
`kaud.io/dev/...` at `dev.kaud.io/...` (and likewise for the others). The site
works without it. Setup and deploy notes are at the top of its `wrangler.toml`.
It also holds the hub's short links (`SHORT_LINKS` in `worker.js`):
`kaud.io/kouncil` answers with a 301 to the Kouncil product page, and
`legacy_redirects` in `_config.yml` is the stub for when the Worker isn't
deployed.

# Search engines

Every page names its department's subdomain as its one address
(`_plugins/public_address.rb`), since the same page also answers at
`kaud.io/<department>/...`. Submit `https://kaud.io/sitemap.xml` once, to a
Search Console property of type Domain, which covers all the subdomains.

| To change...                              | Edit                                             |
|-------------------------------------------|--------------------------------------------------|
| the text under a search result            | `description:` in the page's front matter, or `seo_description:` when the tiles should say something else |
| the title in search results and the tab   | `seo_title:` in its front matter, used as it is  |
| whether a page is listed at all           | `noindex: true` in its front matter              |
| the artist accounts tied to the site      | `_data/profiles.yml`                             |
| what pages say they are (post, game, ...) | `_includes/structured-data.html`                 |
| an old address that should lead somewhere | `legacy_redirects` in `_config.yml`              |

**Before publishing, run `scripts/check_seo.bat`.** It builds the site to a
temporary folder and reports dead redirects, broken structured data, repeated
titles, and every address that is live now but missing from the new build. That
last one is what loses ranking: when a post or project is renamed or removed,
add its old address to `legacy_redirects`.

Releases and shows without a `description` get one made from their front
matter, and games get your role and the genre added to theirs
(`_includes/head.html`). The sitemap is `pages/sitemap.xml`.
`_redirects` (written by `_plugins/legacy_redirects.rb`) and `_headers` are
read by Cloudflare Pages and do nothing on the local server.

The loudness table in "How the Profiles Were Built" (`_data/genre_loudness.yml`)
and the true peak chart in the codec article are written by
`python scripts/make_genre_loudness.py`.
Run it when Kouncil's profiles change.

# The Kouncil product page

`_projects/tools/(2610) Kouncil.html` with `layout: product`, styled by
`_sass/_product.scss` (flat, in the app's own typefaces from
`docs/assets/fonts/site/` and `docs/assets/fonts/kouncil/`) and
`assets/js/product.js`. How the page works is in the comment at the top of
the page file: a fixed layer behind it (the stage) plays each section's
background cuts (`data-bg`, dimmed to `data-dim`), the reader picks which
character speaks from the cast or the switch that floats at the bottom of the
window, and `data-scroll` elements move with the scroll. Its front matter
holds the prices, `buy_url` (the external store link behind every "Buy
Kouncil" button) and `free_url` (the Lite download).
The Lite / Kouncil feature table is `_data/kouncil_features.yml`.

The pictures are in `docs/assets/images/projects/kouncil/product/`. The
background cuts (`bg_<section>_<n>_w` / `_t`, `.mp4` and poster `.jpg`) and
`_data/kouncil_backdrops.yml` (how many each section has) belong together. The
`fb_*` screenshots are the FROGBONES album judged by the Industrial Metal
profile. The page shows small WebP copies of them, so run
`python scripts/make_thumbs.py` after replacing one.

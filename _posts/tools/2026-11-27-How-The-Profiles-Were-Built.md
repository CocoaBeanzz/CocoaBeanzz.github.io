---
math: true
title: "Kouncil: How the Profiles Were Built"
date: 2026-11-27
tags: [Python, Tech, Tech Overview]
project: "Kouncil"
description: "Which tracks are in Kouncil's genre profiles, what evidence each one needed to get in, and how most of the first library failed that bar."
seo_title: "LUFS by Genre: 85 Mastering Profiles and How They Were Built"
seo_description: "Median loudness, true peak and PLR of 85 genres, measured from over 3,000 released masters, and the evidence each track needed to get in."
image: /docs/assets/images/projects/kouncil/posts/curation/thumb.png
also_in: [dev]
---
{%- assign fig = '/docs/assets/images/projects/kouncil/posts/curation/' | relative_url -%}

{% capture list_items %}
Overview
Distributions, not Targets
How a Track Gets In
How Evidence Is Found
Citation Table
{% endcapture %}
{% include elements/list.html title="" type="toc" %}

#### Overview
Kouncil features 85 hand-curated genre and era profiles, spanning over 3000 critically-acclaimed commercially released reference tracks. Each track was sourced at the highest possible source quality, then its analysis across 35 metrics was merged into the `.kprofile` data structure. In an instant, you can pull up any of these profiles and see how your track fits among the greats. For more details on how tracks are assessed against profiles, see [this blog post](/tools/blog/Kouncil-Thresholds).

> The reference track library is decidedly **not** sourced by popularity, but instead by critical reviews of mixing/mastering quality and personal recommendations by working mastering engineers.

### Distributions, not Targets
Mastering styles aren't one-size-fits-all, even within a genre. Kouncil doesn't just measure how far you are from some arbitrary "correct" value, but instead follows the distribution of tracks within genres and shows you where you sit. You can select in the Settings menu whether you want that region to be "that genre but closer to modern standards" or fully true to the genre as it stands. The latter method is particularly useful when matching a particular era's mixing style. 

<img src="{{ fig }}genre-ranges.png" alt="Integrated loudness and dynamic range for a spread of genres, quietest to loudest. Each dot is a released track, a green zone marks the typical range and a white tick the median">
Integrated loudness and dynamic range for a spread of genres, quietest to loudest. Each dot is a released track, a green zone marks the typical range and a white tick the median.
{: .figure-caption}

-14 LUFS is a good example of an arbitrary "correct" value. It's the level Spotify plays music back at by default, and it often gets passed on as the level to master to. In the library, 51 of the 85 genres have a median above it, up to -5.8 LUFS for 2010s brostep, and cool jazz sits at the other end with -19.8. A modern pop master at -14 would be 5.5 dB under its genre's median. [Every genre's numbers are in the appendix](#appendix-loudness-by-genre).

<img src="{{ fig }}tonal-balance.png" alt="Average spectra of the two measured genres that differ most, levelled at 1 kHz, with the middle half of each genre shaded">
Average spectra of the two measured genres that differ most: 2000s-2010s Footwork/Juke against Film Score, levelled at 1 kHz, with the middle half of each genre shaded, 13.7 dB RMS gap.
{: .figure-caption}

### How a Track Gets In
Initial pitched tracks typically originated from renowned records of notable masters, such as the Grammy Awards or Juno Engineering Awards. These pitches were then researched for support by notable publications like Sound on Sound, praise in audiophile articles, and community reviews. Each source counted as a vote, weighted by reputability, and only tracks surpassing a high threshold of multi-source engineering praise made it into the final library. Community votes needed to span multiple threads, to negate bias from single forum posts hyping up an artist. Negative reviews also counted against candidates, and articles or interviews featuring the artist's own review of their work were discarded. 

So, in a nutshell, a track passed the community consensus stage when it met these conditions:

- Community votes: 3+ people across 2+ threads
- Weighted net praise of 6, $$\text{weight} = 1 + \log_2(1 + \text{upvotes})$$, or 3 different communities
- Dissenters no more than a third of supporters
- The discussion specifically praises the production, mixing, and/or mastering of the work

> This was about 7 months of critical listening sessions.

| Tier | What it means | Example Sources used |
|---|---|---|
| Award | A formal award for the recording's engineering | Grammy Best Engineered Album (winners and nominees), Latin Grammy, ARIA, and Juno engineering awards |
| Trade feature | A trade outlet singled out this recording's sound | Sound on Sound and Mix "Classic Tracks" |
| Audiophile citation | An audiophile publication's list | The Absolute Sound Super LP List (2018) |
| Community consensus | Specific, public praise of the production | Best-mixed and best-mastered lists, Reddit and forum consensus across threads |

Profiles were also built to have breadth within their genre. Contributions from a single album were limited to 5 (ideally less than 3 where possible), and only 8 songs from a single artist could make it into a genre profile. Each genre must feature several artists. This prevented any single genre from biasing towards a particular artist's style. 

> My vote also counted for community consensus, but no more than anyone else. I've got a good ear, but I'm no Grammy reviewer!

<img src="{{ fig }}evidence-by-genre.png" alt="Every genre with verified tracks, shipped tracks stacked by evidence tier, verified tracks still waiting on a file in gray, with the 10-track shipping line and 20-track target marked">
Every genre with verified tracks, shipped tracks stacked by evidence tier, verified tracks where I have not yet sourced a sufficiently high resolution file in gray. This boils down to 1,122 awards, 795 trade features, 538 audiophile reviews, and 719 community votes. 
{: .figure-caption}

### How Evidence Is Found

Tracks were pitched by several web scraping and forum API python scripts, covering:
- Award and Classic Tracks archives
- Forums including Reddit, homerecording, KVR, Roon, ASR, Gearspace, and Dogs on Acid
- Smaller-publication articles. These were counted as single community votes

For tracks on the shortlist that needed a little more data, additional scripts sourced articles and forums discussing the track, album, or artist

> Note that mastering quality is inherently subjective, but so is music. The "best masters" may not be your target, but they indicate what's worked for professionals in your genre so far.

<img src="{{ fig }}release-years.png" alt="Shipped tracks by release year, stacked by evidence tier">
Audiophile lists carry the 1950s and 60s, then awards through the modern era.
{: .figure-caption}

### Citation Table
This table cites the reason each track made it into the reference library. You can search, sort, and filter if you're curious about specific tracks or genres. 

{% include elements/kouncil-library.html %}

## Appendix: loudness by genre
Loudness (LUFS), true peak (dBTP) and PLR (dB) are medians. The middle half is the range between the quartiles.

| Genre | Tracks | LUFS | Middle half | True peak | PLR |
|---|--:|--:|--:|--:|--:|
{% for genre in site.data.genre_loudness -%}
| {{ genre.name }} | {{ genre.tracks }} | {{ genre.lufs }} | {{ genre.lufs_low }} to {{ genre.lufs_high }} | {{ genre.true_peak }} | {{ genre.plr }} |
{% endfor %}

## Appendix: the pipeline, script by script

**Finding evidence**
- `harvest_reddit.py` reads Reddit through its official API, plus the cached forum threads and review votes below. It keeps sentences that praise a record's sound and name it, then counts people, threads and communities against the consensus thresholds (section 5).
- `harvest_forums.py` fetches public forum threads (KVR, homerecording, Roon, Audio Science Review) for that count.
- `harvest_grabbed.py` reads pages saved by hand from sites that refuse scripts (Gearspace, Steve Hoffman, Head-Fi, Dogs On Acid). Threads join the count. Review sentences about sound go to a file for me to verify.
- `harvest_reviews.py` looks for production praise in named reviews and lists leads for a person to check.
- `harvest_artist_consensus.py` finds artists whose sound is praised in general. A person approves each before any of their tracks can use it.
- `one_vote_list.py` lists records one vote short of passing, so I can listen and decide. It copies my marks into the vote record before rewriting the list.
- `k_vote_records.py` turns my yes votes into candidate records, labeled as decided by me.

**Checking evidence**
- `evidence_audit.py` checks every row's claim against reference lists: Grammy engineering winners and nominees, The Absolute Sound Super LP List, every Sound on Sound and Mix Classic Tracks article, and review quotes a person confirmed. MusicBrainz confirms the track is on the cited record.
- `prune_unverified.py` takes rows the audit can't confirm out of the lists and sets their audio aside. A row that passes later comes back with its file.
- `import_candidates.py` adds passing records' tracks to the library list, checking that each track is on the record and that the record falls inside its genre's era.
- `backfill_years.py` finds each track's earliest release on MusicBrainz and flags tracks released before their genre's era.
- `apply_genre_cap.py` holds each genre to 100 tracks and 8 per artist.

**Audio file validation**
- `library_fix.py` finds the original release information for each approved track.
- `master_audit.py` judges from a file's tags and dates whether it is the original master.

**Reports and profiles**
- `genre_scoreboard.py` writes GENRE_STATUS.md: each genre's fill, artists and praised records.
- `missing_report.py` writes MISSING_TRACKS.md: every wanted track with no audio yet.
- `export_lists.py` writes the plain track list for each genre.
- `evidence_table.py` writes the per-track evidence table with sources and vote counts.
- `build_reference_profiles.py` measures every track and builds each genre's profile
- `blog_figures.py` generates this article's figures and track tables.

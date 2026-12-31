---
math: true
title: "Reverse-engineering Ableton Live Project Files: An Automated Optimization Script"
date: 2026-12-18
tags: [Audio, Tool, Tech, Data, Tech Overview]
description: "Parsing the XML inside .als files, profiling Live's main thread to find what disconnected control surfaces, clips and device parameters cost, and a command line tool that ranks the fixes and writes an optimized copy of the set."
seo_title: "Ableton Live Lag at Low CPU: Causes, Fixes and a Script"
seo_description: "Why large Ableton Live sets lag while the CPU meter stays low. Unused control surfaces, clips and device parameters, measured, with a tool that optimizes .als files."
image: /docs/assets/images/projects/ableton-optimizer/posts/set-lag/cover.png
also_in: [dev]
---

## Overview
Large Ableton Live sets can lag while the CPU meter stays low.
Clicks register late, and inserting a device can block the interface for seconds, even with playback stopped.
The cause is Live's main thread, which handles the interface and every edit, and which the meter doesn't show.

I profiled that thread to find out what loads it.
The largest cost wasn't in the project at all:

> **Control surfaces configured in Live's settings use CPU even when they aren't plugged in.** Setting six of them to None brought an 87-track set from 97% of a CPU core down to 53%.

### Key Findings
By impact, with loads in percent of one CPU core at idle:

1. **Disconnected control surfaces** - Six cost 44% in an 87-track set, and the cost grows with every track.
2. **Clip count** - 1,000 clips cost about 14%, whether each one lasts a beat or four minutes.
3. **Device parameters** - 100,000 cost about 15%, and add 6.4 seconds to every device insert. Disabled devices count in full.
4. **Freezing** - Doesn't reduce interface lag. Flattening does.

Empty tracks and MIDI notes are close to free.

### The Tool
An `.als` file is gzipped XML, so everything Live has to load can be read without opening Live.
I fitted a cost model to the measurements and wrote a Node.js command line tool that applies it to a project file:

`.als → Gunzip → XML → Set Model → Cost Estimate → Ranked Fixes → Optimized Copy`

The main test case is Dirty Bugs, an 87-track remaster project:

| Dirty Bugs | Original | Optimized |
|---|---|---|
| Main thread busy at idle | 97% | 42% |
| Time to insert a device | about 60 s | about 7 s |
| Clips, take lanes included | 2,095 | 1,275 |
| Devices | 1,954 | 1,292 |
| Device parameters | 116,405 | 101,032 |

Measurements were taken in Live 12 Suite on Windows, on a Ryzen 9 3950X with 32 GB of RAM.
A slower CPU will show higher loads.

## Disconnected Control Surfaces
I had six control surfaces configured in Live's settings, with none of the hardware connected.
Live loads their scripts regardless, and they run on the main thread.

![Stacked bars of main thread load for Dirty Bugs. The original is at 97%, 44 of it from control surfaces. With control surfaces set to None it is at 53%, and after cleanup and rack swap at 42%.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/stages.png "Totals are measured. The split into clips, parameters and tracks comes from the cost model below.")

Setting all six slots to None reduced the load by 44 points, more than every other optimization in this post combined.
It takes a few seconds, doesn't change the project, and applies to every set, since the slots are a global setting.

> **Set every control surface you aren't using to None**, in Settings > Link, Tempo & MIDI.

### Scaling With Tracks
The cost isn't fixed.
With surfaces configured, adding 80 empty tracks to an empty set added 30 points.
With the slots on None, the same tracks added 1.8.

![Four line charts of main thread load against empty tracks, audio clips, MIDI clips and EQ Eights, each with control surfaces configured and set to None. Tracks only cost load with surfaces configured. Clips and EQ Eights cost load either way.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/scaling.png "Main thread load as one factor grows, with the control surface slots configured and set to None.")

Freezing makes it worse.
A test track with 16 racks and 424 clips went from 35% to between 85 and 98% when it was frozen with surfaces configured.

My first round of measurements had the surfaces on, which made tracks look expensive.
I repeated all of it with them off, and the results below use the second run.

## Costs Inside a Set
Minimizing Live doesn't reduce the load, which rules out drawing, and nearly all of the time is in Live's own code, which rules out plugins.
That leaves the contents of the set.

To measure them separately, a script builds sets that each scale one factor, using a track, device and clip from a real project.
A driver then opens each set in a fresh instance of Live, waits for the log to report that loading has finished, and records 20 seconds of idle time with Event Tracing for Windows (ETW).
ETW samples every thread once per millisecond, and the load is the share of samples in which the main thread was running.
Insert times were taken with a stopwatch.

### Clip Count
The cost of a clip is independent of its length.
Covering the same 424 beats in three ways gives:

| One track, 424 beats | Added load |
|---|---|
| 424 audio clips | 15.7 points |
| 1 MIDI clip with 424 notes | 0.4 points |
| 1 audio clip | below measurement noise |

Audio and MIDI clips cost about the same at up to 500 per track, so one MIDI clip per hit is no improvement over chopped audio.

> **In real sets, 1,000 clips cost about 14% of a core, regardless of length or type.** That's less than in these synthetic ones. Notes inside a clip are close to free.

### Device Parameters
Every automatable control of a device counts as one parameter, and an EQ Eight has 137.
400 EQ Eights bring an empty set from 5% to 18%.
With all 400 switched off, the load is still 18%.

> Switching a device off saves audio CPU, but all of its parameters stay loaded. **Interface lag doesn't improve until it's deleted.**

Insert time follows the same count.

![Scatter plot of EQ Eight insert time against parameters in the set. An empty set and 1,000 clips insert instantly, 80 tracks take 0.7 seconds, 400 EQ Eights 3.5 seconds, and Dirty Bugs 7 to 9 seconds.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/insert-time.png "Time to insert one EQ Eight. The dashed line is the rate from the synthetic set.")

This suggests that Live traverses every parameter in the set on each insert, though I can only observe the timing.

### Repeated Racks
Racks are where parameters accumulate.
My saturation rack, PHAT RACK, has 1,550, or 2,076 in its larger variant, and 41 copies of it hold 62% of the parameters in Dirty Bugs.

![Treemap of 116,405 parameters by group, track and device. 41 copies of PHAT RACK, highlighted in orange, hold 72,345 of them, or 62%.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/parameter-map.png "Parameters in the original set by group, track and device. Bright orange is PHAT RACK (Trans), a variant with a transient section.")

> **Every copy of a rack loads all of its parameters.** At 1,500 per copy, 20 copies cost about 4% of a core and 2 seconds per insert.

### Freezing and Flattening
With surfaces off, freezing the same test track made no difference, at 31% before and 30% after.
A frozen track keeps its clips and devices in the set, and adds a freeze clip for each original clip.

> **Freeze to save audio CPU. Flatten to reduce interface lag**, since that's the step that removes the devices.

### Cost Model
The costs are close to linear, so idle load $$L$$ in percent and insert time $$I$$ in seconds can be estimated from the number of tracks $$T$$, clips $$C$$ and parameters $$P$$:

$$\begin{aligned} L = 5.2 &+ 0.022\,T \\ &+ 0.0139\,C \\ &+ 0.000146\,P \end{aligned}$$

$$I = 0.0088\,T + 0.0000639\,P$$

The clip and parameter rates of $$L$$ are fitted to four real sets, and the estimate is within 4 points on each.
They are lower than the synthetic sets suggest, at about 40% of the synthetic cost per clip and 60% per parameter.
I haven't isolated the reason.
Four sets from one machine is a small sample, so the estimate is reliable enough to rank fixes, and shouldn't be read as a benchmark.

## The File Format
The original Dirty Bugs set is 4.4 MB on disk and decompresses to 70.6 MB of XML, with 1.27 million elements over 1.68 million lines.

![Treemap of the XML in the original set. Devices take 57.2 MB or 81%, led by plugins, EQ Eight, EQ Three and racks. Clips take 11.5 MB or 16%, everything else 1.8 MB.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/file-composition.png "The XML of one set by the element it belongs to. A device inside a rack counts under its own type.")

Most of a project file is device state.
Audio is only referenced by path, and MIDI notes take up less than 1%.

### Parameters
Every automatable control is stored as an element with its value, its range and the IDs of its automation and modulation targets.
This is the frequency of one EQ Eight band:

```xml
<Freq>
	<LomId Value="0" />
	<Manual Value="91.8150864" />
	<MidiControllerRange>
		<Min Value="10" />
		<Max Value="22000" />
	</MidiControllerRange>
	<AutomationTarget Id="133319">
		<LockEnvelope Value="0" />
	</AutomationTarget>
	<ModulationTarget Id="133320">
		<LockEnvelope Value="0" />
	</ModulationTarget>
</Freq>
```

An EQ Eight has 137 of these target IDs, whether or not its bands are in use.
Counting the IDs gives a measure of device weight that works for native devices, racks and plugins alike, and it's the parameter count used throughout this post.

### Macro Mappings
A macro doesn't list what it controls.
The mapping is stored on the target parameter, in the same `KeyMidi` element that holds a hardware MIDI mapping:

```xml
<KeyMidi>
	<Channel Value="16" />
	<NoteOrController Value="3" />
</KeyMidi>
```

MIDI channels are numbered 0 to 15, and channel 16 designates a macro.
`NoteOrController` is the index of the macro, on the nearest rack that encloses the device.
Finding everything a macro reaches therefore requires walking the rack's contents and resolving each mapping upward.

### Clips
A clip stores its position, loop, warp markers, fades, envelopes and sample reference.
None of these scale with its length, except for the warp markers in some cases.
A four-minute stem and a single snare hit occupy about the same space.

![The arrangement of Dirty Bugs drawn from the original file and from version 3, one row per track in its Live color. The original has 2,095 clips and version 3 has 905.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/arrangement.png "The arrangement, drawn from the project file. Heavily chopped tracks appear as separate slivers. The bars on the right count clips per track.")

### Routing
Outputs, sends and sidechains are stored as strings such as `AudioOut/GroupTrack` and `AudioIn/Track.45/PostFxOut`.
Resolving them yields a directed graph of the set, and the longest path through it is the largest number of devices that have to be processed one after another.

![Routing graph of the original set and version 3. The longest path is 175 devices in the original, through Wubwub 37, Wubwub 38, 41-Audio, Bass and Main, and 88 in version 3.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/signal-path.png "Tracks as nodes, from the deepest group level (left) to Main (right). The longest path is in orange, with the number of active devices on each track.")

A sidechain makes one track wait for another.
In the original set, two sidechains chain three bass tracks together, and the path to Main is 175 devices long.
The length is a device count, and I haven't timed what it costs in Live.

## The Script
### Audit
`audit.js` parses a set, estimates its load, and ranks the available fixes by the load and insert time they'd save.

![Command Prompt running audit.js on the original set. Idle load is rated severe at 53% of a core, with consolidating chopped clips as the top fix at 23.6 points.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/cli-audit.png "The original set. Each fix lists the tracks that contribute the most, and the way to apply it.")

Load time comes from Live's own log, which records how long each plugin takes to restore.
The project folder is scanned for unused and duplicate audio.

`--goal` searches for the smallest set of fixes that reaches a target load, starting with the least invasive.

![Command Prompt with the goal section of audit.js. A goal of 35% is reached at 34.4% with 110 automatic fixes and 4 by hand.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/cli-goal.png "Reaching 35% from 53.2%. Most of the reduction comes from consolidating clips.")

### Cleanup
`clean.js` applies the fixes that can be automated.
Deleting a disabled device is only safe if nothing can enable it later, so each one is checked for:

- **Automation** - An envelope on the device's switch, in the arrangement or in a clip.
- **Macros** - A macro mapped to the switch, if that macro is automated. A mapped macro that never moves is fine.
- **Dependencies** - A track that other tracks route from, or use as a sidechain source, is kept.

![Command Prompt running clean.js in dry-run mode. It deletes 5 tracks and 93 disabled devices, and keeps 1 muted track and 30 devices whose switch is automated.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/cli-devices.png "A dry run on the original set. 84 of the 93 devices are EQ Threes, 21 on each of four bass tracks.")

The original is never modified.
The result goes to a new file, and only after a track-by-track comparison confirms that nothing outside the plan has changed.

### Hit Detection
Repeated one-shots cost far less as notes in one MIDI clip than as audio clips.
Converting them requires knowing which clips contain the same sound, and file names don't help, since a track is often chopped from a single bounce.

The script reads the audio behind each clip, splits it at onsets, and compares the hits in two ways:

- **Cross-correlation** - Aligned copies of the same recording correlate at 1.0, even at different levels. Each hit is also compared in reverse.
- **Band energy over time** - Two different recordings of a cymbal barely correlate, since their noise differs. Comparing the level of nine frequency bands over the first 100 ms identifies them as similar.

![143 snare hits along the song, colored by sound, with the waveform of each sound below. Four sounds get a pad with 73, 32, 4 and 4 hits. A fifth, transposed one has 29 hits and no pad.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/snare-hits.png "The snare track of Dirty Bugs. Transposed hits are written as muted notes, to be handled by hand.")

Each distinct sound gets a pad, and the hits become notes on a new track with the same routing and mixer settings.
The original audio track stays in place for comparison.

![Command Prompt running clean.js with only the slice step. Ten MIDI tracks would be added, and seven tracks are better kept as audio.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/cli-hits.png "Ten tracks qualify. The estimate rises by a point until the audio tracks they replace are deleted.")

Tracks with time-stretched clips or without repeated hits are skipped.

### Rack Swap
Live has no way to update every instance of a rack.
`swap-rack.js` replaces them all with a newer version taken from another set.

![Contents of PHAT RACK at 1,550 parameters and PHAT RACK 1 at 1,212. A phase disperser made of 21 EQ Threes with 379 parameters is replaced by the Diopser plugin with 263.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/rack-anatomy.png "Widths are proportional to parameters. Devices inside a rack are drawn below it.")

PHAT RACK dispersed phase with 21 EQ Threes in series.
In PHAT RACK 1, I replaced them with a single instance of Diopser, swapped an EQ Eight for an EQ Three, and took out one Saturator and one multiband compressor, which brings a copy from 1,550 to 1,212 parameters.

Each instance keeps its macro values, their automation and MIDI mappings, and its on/off switch.

The devices inside are replaced, so any setting that was changed within one instance is lost.
The script lists those before writing anything.

![Command Prompt running swap-rack.js in dry-run mode. 23 instances go from 34,685 to 27,876 parameters, and 10 of them have internal changes that would be lost.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/cli-swap.png "23 instances of PHAT RACK, and the settings inside them that differ from the original rack.")

### Version History
Live keeps the last ten saves of a set in the Backup folder, so the estimate can also be run over the history of a project.

![Command Prompt with the trend section of audit.js, a bar chart of estimated load over 48 versions from 6.2% in May 2023 to 53% in December 2026 and 36% at the latest save.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/cli-trend.png "48 versions of Dirty Bugs. Loads are estimates, without control surfaces.")

Both of the large drops come from clips.
On December 7, one-shots were moved to MIDI tracks, and on December 8, I consolidated three chopped tracks by hand.

Comparing consecutive saves also shows which tracks are still being edited.
Live reassigns track IDs on some saves, so tracks are matched by name.

![Grid of tracks against 29 saves, colored where a track changed, with the estimated load of each save on top.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/edit-history.png "Every track that changed over the last 29 saves, in its Live color.")

A heavy track that hasn't changed for several sessions is a candidate for flattening.

## Results Across 185 Projects
I ran the estimate on the newest set of every project I have.

![Scatter plot of 185 sets by clips and parameters, with contours at 15, 35 and 50% load. Dirty Bugs is at 36% and a Frog remix at 150%.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/projects.png "Each point is one project. Dashed lines are contours of equal load, and the clip axis is logarithmic.")

- **Median load** - 9.3%, which is responsive.
- **15% or more** - 46 projects. In 35 of them, clips cost more than parameters do.
- **Slow inserts** - 99 projects take over a second per device.
- **Outlier** - A remix with 9,566 clips is estimated at 150%. A thread can't exceed 100%, so this only indicates saturation.

### Template Overhead
`library.js` totals the cost of each device over the same projects.

![Command Prompt running library.js over 185 projects. Baby Drummer v1.1 leads with 699,188 parameters in 41 projects, 16 of them with no clips on its track.](/docs/assets/images/projects/ableton-optimizer/posts/set-lag/cli-library.png "Devices by total parameters. The third count is the projects where its track has no clips.")

The most expensive device is Baby Drummer, a drum kit in my song template.
It holds 15,712 of the template's 18,671 parameters, partly because two of its pads each contain a full PHAT RACK.
Removing it would bring the template from 8.5% to 6.2%, and inserts from 1.4 to 0.4 seconds.

In 16 of the 41 projects that include it, its track has no clips.

> **Everything in a template is paid for in every project, used or not.** A 15,000-parameter kit costs about 2% of a core and 1 second per insert.

## Conclusion
Check the control surface slots before changing anything in a project.
After that, interface lag scales with the number of clips and device parameters in the set.

### Fixing a Set That Lags
In the order I'd try them:

| Action | Measured or estimated effect |
|---|---|
| Set unused control surfaces to None, in Settings > Link, Tempo & MIDI | About 7% of a core each, in an 87-track set |
| Consolidate finished edits (Ctrl+J) | 14% per 1,000 clips removed |
| Delete disabled devices and muted tracks | As much as active ones cost |
| Flatten finished tracks | Everything their devices cost |
| Replace heavy racks with lighter versions | 1.5% and 0.6 s per insert, for every 10,000 parameters removed |

Deleting and flattening are destructive, so save a new version first.

### Starting a New Set
- **Sequence one-shots with MIDI** - A few hundred hits cost several percent as audio clips, and next to nothing as notes in one clip.
- **Watch the parameter count** - Racks and drum kits can hold thousands each. Past about 16,000, every insert takes over a second.
- **Keep large kits out of the template** - Load them from the browser when a song needs them.
- **Use as many tracks as you like** - The devices and clips on them are what cost.

This all applies to interface lag.
For audio dropouts, the CPU meter is the right place to look.

## Next Steps
- **Calibration** - More real sets, and a second machine, to explain why real clips and parameters cost less than synthetic ones.
- **Signal path** - Timing the longest path in Live, to find out what a sidechain dependency costs in audio CPU.
- **Consolidation** - The script can render chopped clips to new audio files, but the results still need to be verified in Live.

## References
- [Ableton Live Manual - Computer Audio Resources and Strategies](https://www.ableton.com/en/manual/computer-audio-resources-and-strategies/)
- [Microsoft - Event Tracing for Windows](https://learn.microsoft.com/en-us/windows/win32/etw/about-event-tracing)
- [RFC 1952 - GZIP File Format](https://www.rfc-editor.org/rfc/rfc1952)

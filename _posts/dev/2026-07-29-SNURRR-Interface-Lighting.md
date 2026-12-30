---
title: "SNURRR: Real-Time Interface Lighting"
date: 2026-07-29
tags: [Audio Programming, DSP, Tech, C++, Tech Overview]
project: "SNURRR"
description: "A lighting system for a 2D plugin interface, where active controls emit light and the edges around them reflect it."
seo_title: "Real-Time Lighting for Audio Plugin Interfaces"
image: /docs/assets/images/projects/SNURRR/posts/lighting/light-off-and-on.png
also_in: [tools]
---

## Overview
In [SNURRR](/dev/projects/2611-snurrr), active controls emit light, and the edges around them reflect it. Turning up a knob tints the rim of the knob beside it with the color of its module. When a module is bypassed, its controls stop emitting light and only reflect what reaches them from their neighbors.

This system gives the interface most of its depth, so there are no drop shadows.

![The Body module without and with the lighting](/docs/assets/images/projects/SNURRR/posts/lighting/light-off-and-on.png "The Body module at the lowest and highest detail settings.")

## Light Registry
Every light is stored in a shared registry under the address of the control that owns it. An entry contains a position, shape, color, radius, and group, where the shape is an arc for knobs and a box for tabs and keys.

Three kinds of objects use the registry:

- Emitters publish their light each time they draw, and remove it when they are hidden or destroyed.
- Receivers register a position and radius, and are marked for redraw when a light within reach changes.
- The overlay is a single transparent control above everything else that paints the glow of every light.

The overlay is necessary because iPlug2 clips each control to its own rectangle. A knob can't draw a glow outside of its bounds, and enlarging those bounds would cause its neighbors to redraw along with it. The overlay uses additive blending, since regular alpha blending would cover the labels underneath the glow.

## Glow Shapes
NanoVG supports linear, radial, and box gradients with two color stops each, but none of these can follow an arc. I build the glow of a knob from four pieces instead, with one band outside of the arc, one band inside of it, and a half disc at either end. Each piece fades with distance from the arc and is cut along the same lines as the pieces beside it, which keeps the seams from being visible.

Tabs only need a box gradient. The feather of a box gradient extends to both sides of its edge, so a box of the same size as the tab would already be at half brightness by the time it reaches the tab's outline. I enlarge the box by at least half of the feather to make up for this.

## Reflections
Each receiver collects the lights within its range and strokes its own outline once per light, using a gradient centered on that light. The reflection is therefore brightest where the outline is closest to the source, and takes on the color of that source. Controls ignore their own lights.

Most of the light on screen comes from the value arcs of the knobs. I tried limiting this to the knob currently being dragged, but the entire interface looked flat without the arcs, so I turned them back on.

## Occlusion
The registry has no concept of depth, so a panel that opens on top of a knob does not block the light of that knob. I handle this in three ways, depending on the panel:

- All of the lights in a module share a group, which can be suppressed as a whole. Bypass uses this as well.
- An occlusion rectangle suppresses every light within a region, for panels that have no lights of their own.
- Lights can be suppressed individually by owner, for panels that emit light of their own.

The registry also outlives the plugin window, so each control has to remove its light when the window closes. Otherwise, the glow would still be there the next time the window opens.

## Performance
Changing a light redraws every edge that reflects it, and iPlug2 merges nearby dirty regions into larger ones. Because of this, most of the optimization went into changing lights less often.

The top edge of each module lights up with its output level, which was the most expensive case. In a debug build, a frame of the main page took 6.3 ms without this strip and 10 ms with my first implementation. Making the strip thinner and skipping silent modules brought this down to 7.7 ms. The play key only switches between an idle and a playing brightness for the same reason, since a continuous level would redraw everything around it on each frame.

## Default State
Light is meant to indicate which parts of the instrument are active, but this did not hold true for a new instance. The brightest objects on screen were the two samplers, neither of which had a file loaded. Empty samplers now stay dark until a file is loaded or the noise generator is selected.

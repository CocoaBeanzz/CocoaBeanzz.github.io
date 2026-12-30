---
name: Wally the Wobblesynth
role: Engineer (Solo)
tools: [Hardware]
tags: [Audio]
image: /docs/assets/images/projects/wally/wally-on-5.jpg
description: Simple analog wobble synthesizer.
seo_title: "Wally the Wobblesynth: Analog Wobble Synth | K Preston"
seo_description: "A handheld, fully analog synthesizer for early dubstep wobble sounds. Schematic, manual and quick start guide."
logo: /docs/assets/images/projects/wally/wally-title.png
genre: Hardware, Synthesizer, Standalone
cover: "/docs/assets/images/projects/wally/wally-on-5.jpg"
---

Wally is a fully analog "Wobblesynth" designed to generate the classic wobble sound reminiscent of early dubstep.

Wally is designed to be simple, handheld, and easily accessible to those without prior experience with synthesizers. The controls have immediate and gratifying results and are calibrated to ranges more likely to produce "acceptable" sounds.

<img src="/docs/assets/images/projects/wally/wally-art.png" alt="Artwork">

## Quick Start Guide

/docs/assets/pdfs/projects/wally/wally-quick-start-guide.pdf

## Manual

/docs/assets/pdfs/projects/wally/wally-manual.pdf

## Schematic
{% assign prefix="/docs/assets/images/projects/wally/wally-" -%}
{% assign filetype=".jpg" -%}
<img src="{{prefix}}schematic{{filetype}}" alt="Schematic">

## Gallery
### Beauty Shots
{% assign prefix="/docs/assets/images/projects/wally/wally-on-" -%}
{% assign filetype=".jpg" -%}
{% capture carousel_images %}
{{prefix}}1{{filetype}}
{{prefix}}2{{filetype}}
{{prefix}}3{{filetype}}
{{prefix}}4{{filetype}}
{{prefix}}5{{filetype}}
{% endcapture %}
{% include elements/carousel.html %}
### Hardware
{% assign prefix="/docs/assets/images/projects/wally/wally-off-" -%}
{% assign filetype=".jpg" -%}
{% capture carousel_images %}
{{prefix}}1{{filetype}}
{{prefix}}2{{filetype}}
{{prefix}}3{{filetype}}
{{prefix}}4{{filetype}}
{{prefix}}5{{filetype}}
{% endcapture %}
{% include elements/carousel.html %}
### Development
{% assign prefix="/docs/assets/images/projects/wally/wally-dev-" -%}
{% assign filetype=".jpg" -%}
{% capture carousel_images %}
{{prefix}}1{{filetype}}
{{prefix}}2{{filetype}}
{{prefix}}3{{filetype}}
{{prefix}}4{{filetype}}
{% endcapture %}
{% include elements/carousel.html %}

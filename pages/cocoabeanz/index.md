---
layout: default
permalink: /cocoabeanz/
seo_title: "CocoaBeanz | Game Soundtracks and Experimental Music"
description: "Game soundtracks of all genres and all kinds of fun experimental stuff by K Preston. Everything is free to download on SoundCloud."
---

{% capture hero_intro %}
<div class="hero-intro-portrait">
{% assign prefix="/docs/assets/images/site/headshots/headshot-" -%}
{% assign filetype=".jpg" -%}
{% capture carousel_images %}
{% assign interval="2500" -%}
{{prefix}}1{{filetype}}
{{prefix}}2{{filetype}}
{{prefix}}3{{filetype}}
{{prefix}}4{{filetype}}
{{prefix}}5{{filetype}}
{{prefix}}6{{filetype}}
{{prefix}}7{{filetype}}
{{prefix}}8{{filetype}}
{% endcapture %}
{% include elements/circlesel.html %}
</div>
<p>
    <b>Hello!</b><br><br>
    I write game soundtracks of all genres and all kinds of fun experimental stuff.<br><br><br>
    Everything is free to download on Soundcloud.<br><br>
    <i>Enjoy :)</i>
</p>
{% endcapture %}
{% include landing/hero.html %}

{% include projects/features.html %}
<section class="band">
<h2 class="section-heading">Portfolio</h2>
<div class="media-pair">
{% include elements/video.html id="4h-pSsVyKsg" %}
{% include elements/soundcloud.html id="playlists/1308055663" %}
</div>
</section>

{% include blog/highlights.html %}

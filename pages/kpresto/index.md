---
layout: default
permalink: /kpresto/
seo_title: "K Presto | Electronic Music with Metal and Baroque Influences"
description: "K Presto is a lil bonk bonk rave frog who makes silly bouncy scratchy screamy thrashy electronic music with metal and baroque influences."
---

{% capture hero_intro %}
<div>
<img class="hero-wordmark" src="{{ '/docs/assets/images/projects/k-presto/KPresto_White.png' | thumb: 960 }}" alt="K Presto">
K Presto is a lil bonk bonk rave frog who makes silly bouncy scratchy screamy thrashy electronic music with metal and baroque influences.
</div>
{% endcapture %}
{% include landing/hero.html %}

{% include projects/features.html %}
{% include blog/highlights.html %}

{%- comment -%}
The ten most recent shows, then a link to the Shows tab, which has
all of them.
{%- endcomment -%}
<section class="band">
    <h2 class="section-heading">Shows</h2>
    {%- assign show_list = site.posts | where_exp: "item", "item.sections contains page.section" | where_exp: "post", "post.tags contains 'Shows'" -%}
    {% include shows/tour-list.html limit=10 %}
    {%- assign shows_page = site.html_pages | where: "url", "/kpresto/shows/" | first -%}
    <a class="more-link" href="{{ shows_page.url | relative_url }}">{{ shows_page.title }}</a>
</section>
<script src="{{ '/assets/js/tour-route.js' | relative_url }}" defer></script>

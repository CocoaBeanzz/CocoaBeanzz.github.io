# Shorthands for articles (posts and project pages), so writing one is a
# matter of pasting things in order. The `article` filter is applied to the
# finished text by _layouts/page.html. The guide for writers is
# docs/dev/writing.md.
#
#   A link alone on its line        becomes the thing it links to:
#       https://youtu.be/ID                       video
#       https://www.youtube.com/watch?v=ID        video
#       https://soundcloud.com/kpresto/fallen     player
#       https://store.steampowered.com/app/ID     Steam widget
#   SoundCloud's own embed code     becomes the player as well
#       /docs/assets/.../file.mp4                 video file
#       /docs/assets/.../file.pdf or .cpp         document or code viewer
#   Pictures on consecutive lines   sit side by side
#   ![alt](picture.png "Caption")   gets its caption underneath
#   ![alt](clip.mp4 "Caption")      a silent clip that plays by itself and
#                                   repeats, anywhere a picture can go
#   ![Name](sound.mp3)              a short sound with its name and waveform.
#                                   Several on consecutive lines share a scale
#   A game's description pasted     becomes rows, each clip beside its text
#   from Steam as HTML
#   Heavy pictures                  are served as a smaller copy. One on its
#                                   own line opens in full on a click
#   Three or more ## headings       get a contents bar, unless the article
#                                   already has one
#
# The parts come from _includes/elements/, so a change there shows up here.
module Jekyll
  module ArticleFilter
    # A paragraph holding nothing but one address. kramdown may or may not
    # have made it a link.
    LONE_LINK = %r{<p>\s*(?:<a\s[^>]*href="([^"]+)"[^>]*>[^<]*</a>|((?:https?://|/docs/assets/)[^\s<]+))\s*</p>}.freeze
    # A link with its own words is a normal link, not a player.
    LINK_TEXT = %r{>([^<]*)</a>}.freeze
    LONE_PICTURES = %r{<p>\s*((?:<img\s[^>]*>\s*(?:<br\s*/?>\s*)?)+)</p>}.freeze
    PICTURE = %r{(<p>\s*|<figure>)?<img\s[^>]*?src="(/docs/assets/images/[^"]+)"[^>]*>(\s*</p>)?}.freeze
    # A clip written as if it were a picture.
    LOOP = %r{<img\s[^>]*?src="(/docs/assets/[^"]+\.(?:mp4|webm))"[^>]*>}.freeze
    # Sounds written as if they were pictures, one per line.
    LONE_SOUNDS = %r{<p>\s*((?:<img\s[^>]*?src="/docs/assets/[^"]+\.(?:mp3|wav)"[^>]*>\s*(?:<br\s*/?>\s*)?)+)</p>}.freeze
    # Steam marks its headings bb_tag and its clips bb_img_ctn.
    STEAM_TEXT = %r{<div class="row">\s*<div class="col">((?:(?!</?div).)*?class="bb_tag"(?:(?!</?div).)*)</div>\s*</div>}m.freeze
    STEAM_CLIP = %r{<span class="bb_img_ctn">.*?</span>}m.freeze
    EDGE_BREAKS = %r{\A(?:\s|<br\s*/?>)+|(?:\s|<br\s*/?>)+\z}.freeze
    # SoundCloud's embed code with the credit line that comes with it. Not the
    # one inside our own player, which is in a <noscript>.
    SOUNDCLOUD_EMBED = %r{(<p>\s*)?(?<!<noscript>)<iframe\s[^>]*w\.soundcloud\.com/player/\?url=([^&"]+)[^>]*></iframe>(?:\s*<div style="font-size: ?10px.*?</div>)?(\s*</p>)?}m.freeze
    HEAVY = 300_000 # bytes. Pictures under this and under PICTURE_WIDTH are left as they are.
    PICTURE_WIDTH = 1600 # px, twice the text column for sharp screens
    HEADING = %r{<h2 id="([^"]+)"[^>]*>(.*?)</h2>}m.freeze

    def article(html)
      html = html.to_s.gsub(LONE_LINK) do |paragraph|
        address = Regexp.last_match(1) || Regexp.last_match(2)
        words = paragraph[LINK_TEXT, 1]
        next paragraph if words && words !~ %r{\A(https?://|/docs/)}

        part_for(address) || paragraph
      end
      html = html.gsub(STEAM_TEXT) { steam_rows(Regexp.last_match(1)) }
      html = html.gsub(LONE_SOUNDS) { sounds(Regexp.last_match(1)) }
      html = html.gsub(LONE_PICTURES) { |paragraph| pictures(Regexp.last_match(1)) || paragraph }
      html = html.gsub(LOOP) { |tag| loop_clip(tag, Regexp.last_match(1)) }
      html = html.gsub(PICTURE) { |tag| lighter(tag, Regexp.last_match(1), Regexp.last_match(2), Regexp.last_match(3)) }
      html = html.gsub(SOUNDCLOUD_EMBED) { soundcloud_player(Regexp.last_match(2), Regexp.last_match(1), Regexp.last_match(3)) }
      html.include?("toc-nav") ? html : with_contents(html)
    end

    # Every image in a folder, in reading order (2 before 10):
    #     {% assign shots = "/docs/assets/images/projects/fish/" | images_in %}
    def images_in(folder)
      folder = "#{folder.to_s.chomp('/')}/"
      @context.registers[:site].static_files.map(&:relative_path)
              .select { |path| path.start_with?(folder) && path !~ %r{\A.{#{folder.length}}.*/} && path =~ /\.(png|jpe?g|gif|webp)\z/i }
              .sort_by { |path| path.scan(/\d+|\D+/).map { |piece| piece =~ /\d/ ? [0, piece.to_i, ""] : [1, 0, piece] } }
    end

    private

    # One row per heading, with the first clip that follows it. A part with no
    # clip is text alone.
    def steam_rows(text)
      rows = text.split(/(?=<h2 class="bb_tag")/).map do |part|
        clip = part[STEAM_CLIP]
        heading = part[%r{<h2.*?</h2>}m]
        words = part.sub(clip.to_s, "").sub(heading.to_s, "").gsub(%r{</?p[^>]*>}, "").gsub(EDGE_BREAKS, "")
        %(<div class="steam-row">#{clip}<div>#{heading}<p>#{words}</p></div></div>)
      end
      %(<div class="steam-rows">#{rows.join}</div>)
    end

    def part_for(address)
      address = address.gsub("&amp;", "&").gsub("–", "--") # kramdown turns -- into a dash
      case address
      when %r{\Ahttps?://(?:youtu\.be/|(?:www\.)?youtube\.com/(?:watch\?v=|shorts/))([\w-]+)(?:.*[?&]list=([\w-]+))?}
        element("video", "id" => Regexp.last_match(1), "list" => Regexp.last_match(2))
      when %r{\Ahttps?://(?:www\.)?soundcloud\.com/[^/]+/.+}
        element("soundcloud", "url" => address)
      when %r{\Ahttps?://store\.steampowered\.com/app/(\d+)}
        element("steam-widget", "id" => Regexp.last_match(1))
      when %r{\A/docs/assets/.+\.(mp4|webm)\z}
        %(<video class="article-video" controls playsinline preload="metadata" src="#{address}"></video>)
      when %r{\A/docs/assets/.+\.(pdf|cpp|h|hpp|c|cs|py|js|lua)\z}
        element("file-viewer", "id" => address[%r{([^/]+)\z}].gsub(/\W+/, "-"), "src" => address, "lang" => Regexp.last_match(1))
      end
    end

    # A player can't stand in a paragraph, so text before or after the embed
    # in the same one gets its paragraph closed or opened.
    def soundcloud_player(source, opening, closing)
      "#{'</p>' if closing && !opening}#{element('soundcloud', 'source' => source)}#{'<p>' if opening && !closing}"
    end

    def element(name, params)
      written = params.reject { |_, value| value.nil? }.map { |key, value| %(#{key}="#{value}") }.join(" ")
      Liquid::Template.parse("{% include elements/#{name}.html #{written} %}").render!(@context)
    end

    # Nil leaves the paragraph alone: a single picture without a caption.
    def pictures(tags)
      images = tags.scan(/<img\s[^>]*>/)
      return nil if images.any? { |image| image =~ /\s(style|width|class)=/ } # placed by hand
      return nil if images.length == 1 && images.first !~ /\stitle="/

      figures = images.map do |image|
        caption = image[/\stitle="([^"]*)"/, 1]
        picture = image.sub(/\stitle="[^"]*"/, "")
        "<figure>#{picture}#{"<figcaption>#{caption}</figcaption>" if caption}</figure>"
      end
      images.length == 1 ? figures.first : %(<div class="picture-row">#{figures.join}</div>)
    end

    # assets/js/sounds.js draws the waveforms. The caption can be on any of
    # the lines and belongs to all of them.
    def sounds(tags)
      rows = tags.scan(/<img\s[^>]*>/).map do |tag|
        name = tag[/\salt="([^"]*)"/, 1].to_s
        source = tag[/\ssrc="([^"]*)"/, 1]
        %(<div class="sound"><button type="button" title="Play">#{name}</button><audio controls preload="none" src="#{source}"></audio></div>)
      end
      caption = tags[/\stitle="([^"]*)"/, 1]
      %(<figure class="sounds">#{rows.join}#{"<figcaption>#{caption}</figcaption>" if caption}</figure>)
    end

    # assets/js/site.js takes the controls away and plays the clip while it is
    # in view. Without scripts, or for visitors who asked for less motion, it
    # stays an ordinary video. Browsers only autoplay muted clips.
    def loop_clip(tag, source)
      words = tag[/\salt="([^"]*)"/, 1].to_s
      label = words.empty? ? "" : %( aria-label="#{words}")
      %(<video class="article-loop" controls loop muted playsinline preload="metadata" src="#{source}"#{label}></video>)
    end

    # `opening` and `closing` are the paragraph or figure around the picture.
    # One that shares its paragraph with text is only made lighter.
    def lighter(tag, opening, source, closing)
      file = File.join(@context.registers[:site].source, source.gsub("%20", " "))
      return tag unless File.file?(file)

      # A wide diagram can weigh very little and still be unreadable at the
      # width of the column, so width counts too. GIFs have no size here and
      # stay as they are, which keeps them moving.
      width, = Thumbs.size_of(file) if file =~ /\.(png|jpe?g)\z/i
      return tag unless File.size(file) > HEAVY || width.to_i > PICTURE_WIDTH

      copy = Liquid::Template.parse("{{ source | thumb: #{PICTURE_WIDTH} }}").render!({ "source" => source }, registers: @context.registers)
      image = tag.delete_prefix(opening.to_s).delete_suffix(closing.to_s).sub(%(src="#{source}"), %(src="#{copy}"))
      image = image.sub("<img ", '<img loading="lazy" ') unless image.include?("loading=")
      return "#{opening}#{image}#{closing}" unless opening == "<figure>" || (opening && closing)

      label = image =~ /\salt="[^"]+"/ ? "" : ' aria-label="Open the full picture"' # the alt text names it otherwise
      %(#{opening}<a class="picture-link" href="#{source}"#{label}>#{image}</a>#{closing})
    end

    def with_contents(html)
      headings = html.scan(HEADING)
      return html if headings.length < 3

      links = headings.map { |id, title| %(<a href="##{id}">#{title.gsub(/<[^>]+>/, '').strip}</a>) }
      # Ahead of the wrappers the first heading sits in, if there are any, so
      # the bar never becomes a column beside it.
      html.sub(%r{(?:<div[^>]*>\s*)*<h2 id="}) { |first| %(<nav class="toc-nav">#{links.join("\n")}</nav>\n#{first}) }
    end
  end
end

Liquid::Template.register_filter(Jekyll::ArticleFilter)

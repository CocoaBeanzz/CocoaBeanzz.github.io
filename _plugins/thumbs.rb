# Serves small copies of large images.
#
# The images in docs/assets/images/ are originals, often 2 to 12 MB each. A
# listing page shows dozens at a few hundred pixels wide, so templates ask
# for a smaller copy with the `thumb` filter:
#
#     {{ post.image | thumb: 960 }}           960 px wide, WebP
#     {{ page.image | thumb: 1200, "jpg" }}   JPEG, for link previews, since
#                                             some apps can't show WebP there
#
# The `ratio` filter gives a picture's shape: {{ post.image | ratio }}
#
# The copies are made locally by `python scripts/make_thumbs.py` and
# committed, because the GitHub build has no image tools. Forgetting to run
# it breaks nothing: an image with no copy is served as the original, and the
# build prints how many are missing.
#
# A copy lives at
#     docs/assets/images/thumbs/<width>/<path of the original>.<size>.webp
# where <size> is the original's size in bytes. Replacing an original with a
# new export changes its size, so the outdated copy stops matching and the
# original shows until the script is run again.
#
# Each build writes the list of missing copies to WANTED_FILE, which is what
# the script reads. Neither side has to know which templates use which sizes.
require "fileutils"
require "set"

module Jekyll
  module Thumbs
    IMAGE_ROOT = "/docs/assets/images/".freeze
    THUMB_ROOT = "/docs/assets/images/thumbs/".freeze
    # Dot folders are ignored by Jekyll, so writing here never sets off
    # another rebuild of the local server.
    WANTED_FILE = ".jekyll-cache/thumbs-wanted.txt".freeze

    @wanted = Set.new
    class << self
      attr_reader :wanted

      # [width, height] from the header of a PNG or JPEG, read again only when
      # the file changes. The local server runs for days, so a size kept by name
      # alone would outlive the picture it was read from.
      def size_of(file)
        (@sizes ||= {})[[file, File.mtime(file)]] ||= File.open(file, "rb") do |io|
          start = io.read(24)
          next start[16, 8].unpack("NN") if start.start_with?("\x89PNG".b)
          next [] unless start.start_with?("\xFF\xD8".b)

          # JPEG: a chain of segments, each a marker and a length. The one
          # marked C0 to CF (not C4, C8 or CC) holds the size.
          io.seek(2)
          size = []
          while (marker = io.read(4)) && marker.bytesize == 4
            _, kind, length = marker.unpack("CCn")
            if (0xC0..0xCF).cover?(kind) && ![0xC4, 0xC8, 0xCC].include?(kind)
              size = io.read(5).unpack("Cnn")[1, 2].reverse
              break
            end
            io.seek(length - 2, IO::SEEK_CUR)
          end
          size
        end
      end
    end

    # Width over height of one of our own pictures, "1.7778", for CSS that has to
    # make room before it loads. Of pictures on other sites it knows two kinds,
    # Steam's headers and SoundCloud's covers. 1.5 for anything it can't read.
    def ratio(path)
      return 2.1395 if path.to_s =~ %r{steamstatic\.com/.*/header\.jpg}
      return 1 if path.to_s.include?("sndcdn.com/artworks")

      file = File.join(@context.registers[:site].source, path.to_s.strip.gsub("%20", " "))
      return 1.5 unless path.to_s.strip.start_with?(IMAGE_ROOT) && File.file?(file)

      width, height = Thumbs.size_of(file)
      width ? (width.to_f / height).round(4) : 1.5
    end

    def thumb(path, width, format = "webp")
      path = path.to_s.strip
      # Only our own photos. GIFs stay as they are since they may be animated.
      return path unless path.start_with?(IMAGE_ROOT) && path =~ /\.(png|jpe?g)\z/i

      source_dir = @context.registers[:site].source
      file_path = path.gsub("%20", " ") # some front matter has escaped spaces
      original = File.join(source_dir, file_path)
      return path unless File.file?(original)

      relative = file_path.delete_prefix(IMAGE_ROOT)
      copy = "#{THUMB_ROOT}#{width}/#{relative}.#{File.size(original)}.#{format}"
      return copy.gsub(" ", "%20") if File.file?(File.join(source_dir, copy))

      Thumbs.wanted << [width, file_path, copy].join("\t")
      path
    end
  end
end

Liquid::Template.register_filter(Jekyll::Thumbs)

Jekyll::Hooks.register :site, :post_write do |site|
  wanted = Jekyll::Thumbs.wanted
  list_path = File.join(site.source, Jekyll::Thumbs::WANTED_FILE)
  FileUtils.mkdir_p(File.dirname(list_path))
  File.write(list_path, wanted.sort.join("\n"))
  unless wanted.empty?
    Jekyll.logger.warn "Thumbs:", "#{wanted.size} images have no small copy yet. " \
                                  "Run: python scripts/make_thumbs.py"
  end
  wanted.clear
end

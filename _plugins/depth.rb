# Finds the depth map of a photo, for the parallax on banners.
#
#     {{ hero.image | depth }}     the address of its map, or nothing
#
# A map is a small gray picture, near things light and far things dark, made by
# `python scripts/make_depth.py <photo>`. Having one is what turns the effect
# on, so a photo without a map is simply a still photo. The map of
#     docs/assets/images/projects/x/1.jpg
# is
#     docs/assets/images/depth/projects/x/1.jpg.png
module Jekyll
  module Depth
    IMAGE_ROOT = "/docs/assets/images/".freeze
    DEPTH_ROOT = "/docs/assets/images/depth/".freeze

    def depth(path)
      path = path.to_s.strip
      return unless path.start_with?(IMAGE_ROOT)

      map = "#{DEPTH_ROOT}#{path.delete_prefix(IMAGE_ROOT)}.png"
      source_dir = @context.registers[:site].source
      map if File.file?(File.join(source_dir, map.gsub("%20", " ")))
    end
  end
end

Liquid::Template.register_filter(Jekyll::Depth)

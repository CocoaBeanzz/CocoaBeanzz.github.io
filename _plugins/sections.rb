# Lets a project or post appear in more than one department.
#
# A file's home department is the folder it sits in (_projects/games/,
# _posts/dev/, ...). That decides its address and which navbar its own page
# shows. To also list it in other departments, add to its front matter:
#
#     also_in: [dev]
#     also_in: [dev, tools]
#
# This generator gives every project and post a `sections` list: its home
# department first, then anything in `also_in`. Every listing on the site
# (project grid, blog, landing features, highlights, shows, tag pages) asks
# "does this item's `sections` contain the department being viewed?", so one
# list drives them all. The item still has a single page, at its home address.
#
# It also gives every project an `order` value for sorting. Jekyll keeps
# projects in order of file path, which starts with the department folder. So
# once a listing mixes folders, each folder's projects come out as a separate
# run instead of interleaving by date. `order` is built from the "(YYMM)" at
# the start of the file name alone, ignoring the folder, and listings sort on
# it. Posts do not need this: Jekyll already orders them by date across
# folders.
#
# Last, it tidies each department's `hero` in _data/sections.yml, which may
# be one image path or a list (see the notes at the top of that file). After
# this runs every department has:
#     heroes         list of { "image" => path, "position" => crop setting }.
#                    One with a `link` also has "url", "title" and "caption"
#     hero           the first image's path          (hub panel)
#     hero_position  the first image's crop setting  (hub panel)
module Jekyll
  class SectionsGenerator < Generator
    safe true
    priority :highest # other generators and all templates read `sections`

    def generate(site)
      # Ids from _data/sections.yml, to catch typos in `also_in`.
      known_ids = (site.data["sections"] || []).map { |section| section["id"] }

      (site.collections["projects"].docs + site.posts.docs).each do |doc|
        home = doc.data["section"]
        # `also_in: dev` (a bare word instead of a list) is accepted too.
        extra = Array(doc.data["also_in"]).map(&:to_s)

        unknown = extra - known_ids
        unless unknown.empty?
          Jekyll.logger.warn "Sections:", "#{doc.relative_path} has also_in #{unknown.inspect}, " \
                                          "which is not a department in _data/sections.yml"
        end

        doc.data["sections"] = ([home] + extra).compact.uniq
      end

      site.collections["projects"].docs.each do |doc|
        doc.data["order"] = order_key(doc)
        doc.data["made"] = made_label(doc.data["order"])
      end

      pages = (site.collections["projects"].docs + site.posts.docs).to_h { |doc| [page_address(doc.url), doc] }
      (site.data["sections"] || []).each do |section|
        normalize_heroes(section)
        section["heroes"].each { |hero| add_source(hero, pages, section["id"]) }
      end
    end

    private

    # Accepts `hero` as a path, a list of paths, or a list mixing paths and
    # { image:, position: } entries. Entries without their own position take
    # the department's `hero_position`, or the middle of the image.
    def normalize_heroes(section)
      default_position = section["hero_position"] || "center"
      entries = section["hero"].is_a?(Array) ? section["hero"] : [section["hero"]]

      section["heroes"] = entries.compact.map do |entry|
        if entry.is_a?(Hash)
          entry.merge("position" => entry["position"] || default_position)
        else
          { "image" => entry, "position" => default_position }
        end
      end

      first = section["heroes"].first
      section["hero"] = first && first["image"]
      section["hero_position"] = first && first["position"]
    end

    # What the banner's popup says about the page its image comes from. A link
    # to a page that isn't there, such as an unpublished draft, leaves the image
    # without one instead of sending visitors to an error page.
    def add_source(hero, pages, section_id)
      return unless hero["link"]

      page = pages[page_address(hero["link"])]
      unless page
        Jekyll.logger.warn "Sections:", "the #{section_id} hero links to #{hero['link']}, which is not a published post or project"
        return
      end

      hero["url"] = page.url
      hero["title"] = page.data["name"] || page.data["title"]
      hero["caption"] ||= page.data["description"]
    end

    def page_address(url)
      url.delete_suffix("/").delete_suffix(".html")
    end

    # The date in a sort key as people read it: "2401 ..." is "Jan 2024", and
    # "1700 ...", which has no month, is "2017". Nil for a file with no prefix.
    def made_label(order)
      year = 2000 + order[0, 2].to_i
      month = order[2, 2].to_i
      return nil if order.start_with?("0000")

      month.between?(1, 12) ? "#{Date::ABBR_MONTHNAMES[month]} #{year}" : year.to_s
    end

    # Sortable text for a project file named "(YYMM) Name.md": the number,
    # padded to four digits, then the day of its `released` date if it has one,
    # then the file name, so two projects from the same month always come out in
    # the same order. A two-digit prefix is a year
    # on its own ("(17)" sorts as 1700, the start of 2017). A file with no
    # prefix sorts first, which listings show last since they go newest first.
    def order_key(doc)
      file_name = File.basename(doc.path)
      digits = file_name[/\A\((\d+)\)/, 1].to_s
      digits += "00" if digits.length == 2
      released = doc.data["released"]
      day = released.respond_to?(:day) ? released.day : 0
      format("%04d %02d %s", digits.to_i, day, file_name)
    end
  end
end

# Lets a date in front matter leave out its day, or its month and day.
#
#     date: 2021-07-15     shown as "15 July 2021"
#     date: 2021-07        shown as "July 2021"
#     date: 2021           shown as "2021"
#
# Works for the fields in FIELDS below. Such a date sorts as the first day of
# its month or year. A post's file name still starts with a full date, because
# Jekyll finds posts by it, but the `date` inside the file is what gets shown.
#
# In templates use `date_to_string` ("15 Jul 2021") or `date_to_long_string`
# ("15 July 2021"). Liquid's own `date: "%d"` can't tell, and prints a 1.
module Jekyll
  # A Time that remembers how much of it was written down. It stays a Time so
  # that sorting, the feed and every other filter work as they do for any date.
  class PartialDate < Time
    FIELDS = %w[date updated released].freeze
    WRITTEN = /\A(\d{4})(?:-(\d{1,2}))?\z/

    # The PartialDate for "2021-07" or 2021, or nil for anything else.
    def self.read(value)
      year, month = value.to_s.match(WRITTEN)&.captures
      return unless year && (month.nil? || month.to_i.between?(1, 12))

      new(year.to_i, (month || 1).to_i).tap { |date| date.instance_variable_set(:@has_month, !month.nil?) }
    end

    # Replaces the partial dates in a page's front matter, in place.
    def self.read_all(front_matter)
      FIELDS.each { |field| front_matter[field] = read(front_matter[field]) || front_matter[field] if front_matter.key?(field) }
    end

    # month_format is "%b" for "Jul" or "%B" for "July".
    def shown(month_format)
      strftime(@has_month ? "#{month_format} %Y" : "%Y")
    end

    # As written, since Jekyll turns a post's date into text and parses it
    # again each time it merges front matter.
    def to_s
      strftime(@has_month ? "%Y-%m" : "%Y")
    end
  end

  module PartialDateParsing
    def parse_date(input, *message)
      PartialDate.read(input) || super
    end
  end
  Utils.singleton_class.prepend(PartialDateParsing)

  # Jekyll itself only parses `date`. This covers the other fields.
  module PartialDateFields
    def merge_data!(other, **options)
      PartialDate.read_all(other)
      super
    end
  end
  Document.prepend(PartialDateFields)

  module PartialDateFilters
    def date_to_string(date, *style)
      date.is_a?(PartialDate) ? date.shown("%b") : super
    end

    def date_to_long_string(date, *style)
      date.is_a?(PartialDate) ? date.shown("%B") : super
    end
  end
end

Liquid::Template.register_filter(Jekyll::PartialDateFilters)

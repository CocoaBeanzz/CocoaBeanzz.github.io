# One Markdown file, cut into the parts you can tap: its front matter and its
# blocks. A block is what stands between two empty lines (a paragraph, a
# picture, a heading), except where cutting there would break something. See
# `blocks`.
#
# Replacing a block touches only that block's lines. Everything else in the
# file keeps its exact bytes, line endings included.
require "yaml"
require "date"

class ArticleFile
  Block = Struct.new(:first, :last, :text) # line numbers in the file, from 0

  LIQUID_PAIRS = "capture|if|unless|for|case|comment|raw|highlight|tablerow".freeze
  LIQUID_OPEN  = /\{%-?\s*(?:#{LIQUID_PAIRS})\b/.freeze
  LIQUID_CLOSE = /\{%-?\s*end(?:#{LIQUID_PAIRS})\b/.freeze
  HTML_PAIRS = "div|table|ul|ol|pre|details|figure|section|script|style|video|blockquote|center".freeze
  HTML_OPEN  = /<(?:#{HTML_PAIRS})\b/i.freeze
  HTML_CLOSE = %r{</(?:#{HTML_PAIRS})\s*>}i.freeze
  FENCE = /\A\s{0,3}(```+|~~~+)/.freeze
  LIST_ITEM = /\A\s{0,3}(?:[-*+]|\d+\.)\s/.freeze

  attr_reader :raw

  def initialize(raw)
    @raw = raw.dup.force_encoding("UTF-8")
    raise ArgumentError, "The file isn't valid UTF-8 text." unless @raw.valid_encoding?

    @lines = @raw.lines
    @line_end = @raw.include?("\r\n") ? "\r\n" : "\n"
    closing = (1...@lines.length).find { |number| @lines[number] =~ /\A(---|\.\.\.)\s*\z/ } if @lines.first.to_s =~ /\A\uFEFF?---\s*\z/
    raise ArgumentError, "The file has to start with its details between two --- lines." unless closing

    @front = Block.new(1, closing - 1, text_of(1, closing - 1))
    @body_start = closing + 1
  end

  def self.read(path)
    new(File.binread(path))
  end

  def front_text
    @front.text
  end

  # The front matter as Jekyll will read it. Raises ArgumentError with a
  # message for the writer if it can't be read.
  def front_data
    parsed = YAML.safe_load(front_text, permitted_classes: [Date, Time], aliases: true) || {}
    raise ArgumentError, "The details need one `name: value` per line." unless parsed.is_a?(Hash)

    parsed
  rescue Psych::Exception => e
    raise ArgumentError, "The details can't be read: #{e.message.sub(/\A\(.*?\): /, '')}"
  end

  def body
    @lines[@body_start..-1].join
  end

  # A cut is only made at an empty line that is outside a code fence, a Liquid
  # pair such as capture...endcapture, an HTML comment and an HTML element.
  # These stay together as well:
  #   - a list with empty lines between its items
  #   - a capture and the include after it that uses it
  #   - a {: .class} line and the block it belongs to
  def blocks
    @blocks ||= joined(cut_at_empty_lines)
  end

  # The body with an HTML comment ahead of every block, which survives into
  # the finished page and tells the browser which block it is looking at. With
  # `index` and `text`, that block is shown as if it had been changed already.
  def marked_body(index = nil, text = nil)
    pieces = []
    position = @body_start
    blocks.each_with_index do |block, number|
      pieces << @lines[position...block.first].join
      # {%- eats the empty line ahead of it, and the marker needs that line.
      pieces << "<!--e#{number}-->\n\n"
      pieces << (number == index ? "#{text}\n" : @lines[block.first..block.last].join)
      position = block.last + 1
    end
    # Nothing may follow an HTML element the article never closes.
    "#{pieces.join}#{@lines[position..-1].join}#{"\n\n<!--eend-->\n" unless @left_open}"
  end

  # The file's new contents. `part` is a block's number, "front" or "all".
  # `original` is the text the writer started from. If the file was changed
  # elsewhere in the meantime, the block is looked up by that text. Nil means
  # it can't be found any more, or not with certainty.
  def replace(part, original, text)
    text = text.gsub("\r\n", "\n")
    return (original == normalized(@raw) ? with_line_ends(text) : nil) if part == "all"

    block = part == "front" ? (@front if @front.text == original) : locate(part, original)
    return nil unless block

    after = @lines[(block.last + 1)..-1]
    replacement = text.strip.empty? ? "" : with_line_ends("#{text.sub(/\n+\z/, '')}\n")
    after = after.drop(1) if replacement.empty? && after.first.to_s.strip.empty? # don't leave two empty lines
    @lines[0...block.first].join + replacement + after.join
  end

  def whole_text
    normalized(@raw)
  end

  private

  def locate(index, original)
    return blocks[index] if blocks[index] && blocks[index].text == original

    same = blocks.select { |block| block.text == original }
    same.length == 1 ? same.first : nil
  end

  def normalized(text)
    text.gsub("\r\n", "\n")
  end

  def with_line_ends(text)
    text.gsub("\n", @line_end)
  end

  def text_of(first, last)
    normalized(@lines[first..last].join).chomp
  end

  def cut_at_empty_lines
    ranges = []
    start = nil
    fence = nil
    liquid = html = 0
    in_comment = false
    (@body_start...@lines.length).each do |number|
      line = @lines[number]
      if line.strip.empty? && !fence && liquid <= 0 && html <= 0 && !in_comment
        ranges << [start, number - 1] if start
        start = nil
        next
      end
      start ||= number

      if fence
        fence = nil if line =~ /\A\s{0,3}#{Regexp.escape(fence)}/
        next
      elsif line =~ FENCE
        fence = Regexp.last_match(1)
        next
      end
      in_comment = line.rindex("<!--").to_i >= line.rindex("-->").to_i if line.include?("<!--") || line.include?("-->")
      liquid += line.scan(LIQUID_OPEN).length - line.scan(LIQUID_CLOSE).length
      html += line.scan(HTML_OPEN).length - line.scan(HTML_CLOSE).length
    end
    # The end of the file closes whatever is still open.
    @left_open = html.positive?
    ranges << [start, last_written_line] if start
    ranges
  end

  def last_written_line
    (@lines.length - 1).downto(@body_start).find { |number| !@lines[number].strip.empty? }
  end

  def joined(ranges)
    groups = []
    ranges.each do |first, last|
      groups.any? && together?(groups.last, first) ? groups.last[1] = last : groups << [first, last]
    end
    groups.map { |first, last| Block.new(first, last, text_of(first, last)) }
  end

  def together?(before, next_first)
    next_line = @lines[next_first]
    last_line = @lines[before[1]]
    in_list = @lines[before[0]..before[1]].any? { |line| line =~ LIST_ITEM } # it may start under a heading
    return true if in_list && (next_line =~ LIST_ITEM || next_line =~ /\A(?: {2,}|\t)/)

    last_line =~ /\{%-?\s*endcapture\s*-?%\}\s*\z/ || next_line =~ /\A\{:/ || (before[0] == before[1] && last_line =~ /\A\{:/)
  end
end

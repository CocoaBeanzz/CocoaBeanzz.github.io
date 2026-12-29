# Checks the editor against every article on the site. Changes no files.
#
#     bundle exec ruby _editor/test.rb
#
# 1. The markers that make blocks tappable don't change how an article looks.
# 2. Replacing a block changes that block and nothing else in the file.
require_relative "live_site"

Jekyll.logger.log_level = :error
folder = File.expand_path("..", __dir__)
live = LiveSite.new(folder)
site = live.instance_variable_get(:@site)
problems = []

def bare(html)
  html.gsub(/<!--e(?:\d+|end)-->/, "").gsub(/\s+/, " ").gsub(/ ?(<[^>]+>) ?/, '\1')
end

live.articles.each do |doc|
  path = live.relative_path(doc)
  file = ArticleFile.read(doc.path)
  marked, = live.render_article(doc)
  content = doc.content
  plain = Jekyll::Renderer.new(site, doc, site.site_payload).run
  doc.content = content
  if bare(marked) != bare(plain)
    a, b = bare(plain), bare(marked)
    at = (0...a.length).find { |i| a[i] != b[i] } || a.length
    problems << "#{path}: looks different with markers\n    plain:  #{a[[at - 60, 0].max, 140]}\n    marked: #{b[[at - 60, 0].max, 140]}"
  end

  file.blocks.each_with_index do |block, index|
    problems << "#{path}: block #{index} isn't kept as it is" unless file.replace(index, block.text, block.text) == file.raw || !file.raw.end_with?("\n")
    # As if three lines had been added above it on the PC in the meantime.
    next if file.blocks.count { |other| other.text == block.text } > 1

    moved = ArticleFile.new(file.raw.sub(/^---\s*$(.*?)^---\s*$/m) { |front| "#{front}\n\nNew line.\n\n" })
    changed = moved.replace(index, block.text, "CHANGED")
    problems << "#{path}: block #{index} is lost when the file changes" unless changed&.include?("CHANGED")
  end
end

puts problems
sizes = live.articles.flat_map { |doc| ArticleFile.read(doc.path).blocks.map { |block| block.text.lines.length } }
puts "#{live.articles.length} articles, #{sizes.length} blocks, longest #{sizes.max} lines, #{problems.length} problems"
exit(problems.empty? ? 0 : 1)

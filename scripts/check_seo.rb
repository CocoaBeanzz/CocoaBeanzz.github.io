# Looks over the site for the things that cost search ranking. Run it before
# publishing, by double-clicking scripts/check_seo.bat, or:
#
#     bundle exec ruby scripts/check_seo.rb
#
# It builds the site into a temporary folder first, about half a minute, and
# leaves _site and a running local server alone. To check a build that is there
# already, name its folder: ruby scripts/check_seo.rb path/to/build
#
# PROBLEM lines should be fixed first. NOTE lines are worth a look.
# The exit code is 1 when there is a problem.
#
# The check that matters most: every address in the live sitemap still has to
# work in the new build. Renaming or removing a post or project breaks its old
# address, and with it the links and ranking that address had. The fix is a line
# under `legacy_redirects` in _config.yml. Without a connection, or with
# --offline, this one check is skipped.
require "cgi"
require "json"
require "net/http"
require "rexml/document"
require "tmpdir"

# The longest text Google tends to show before it cuts off.
TITLE_LENGTH = 70
LIVE_SITEMAP = "https://kaud.io/sitemap.xml"

given_folder = ARGV.find { |argument| !argument.start_with?("--") }
if given_folder
  SITE = File.expand_path(given_folder)
else
  SITE = Dir.mktmpdir("kaud-check")
  at_exit { FileUtils.remove_entry(SITE) }
  puts "Building..."
  Dir.chdir(File.expand_path("..", __dir__)) do
    system("bundle", "exec", "jekyll", "build", "--quiet", "--destination", SITE) || abort("The build failed.")
  end
end

$problems = 0
def problem(text)
  $problems += 1
  puts "PROBLEM  #{text}"
end

def note(text)
  puts "NOTE     #{text}"
end

# https://dev.kaud.io/blog/x -> /dev/blog/x, the path inside _site
def site_path(address)
  department, path = address.match(%r{\Ahttps://(?:(\w+)\.)?kaud\.io(/.*)?\z})&.captures
  return unless path

  department ? "/#{department}#{path}" : path
end

# Compared by listing the folder, since Windows ignores upper and lower case
# and the live server does not.
def built?(path)
  file = SITE + CGI.unescape(path.end_with?("/") ? "#{path}index.html" : path)
  [file, "#{file}.html"].any? do |name|
    File.file?(name) && Dir.children(File.dirname(name)).include?(File.basename(name))
  end
end

def sitemap_addresses(xml)
  REXML::Document.new(xml).elements.collect("//url/loc", &:text)
end

abort "No build in #{SITE}." unless File.file?("#{SITE}/sitemap.xml")

listed = sitemap_addresses(File.read("#{SITE}/sitemap.xml"))
if listed.any? { |address| address.start_with?("http://") }
  abort "#{SITE} was made by the local server, whose addresses are localhost. Leave the folder out to get a new build."
end

redirects = File.readlines("#{SITE}/_redirects", chomp: true).reject(&:empty?).map(&:split)
redirected = redirects.map(&:first)

# Redirects
redirected.tally.each { |from, times| problem "#{from} is redirected #{times} times" if times > 1 }
redirects.each do |from, target, *|
  path = site_path(target)
  problem "#{from} redirects to #{target}, which doesn't exist" if path && !built?(path)
  problem "#{from} redirects to #{target}, which redirects again" if path && redirected.include?(path)
end

# Sitemap
listed.each { |address| problem "The sitemap lists #{address}, which doesn't exist" unless built?(site_path(address)) }

# Pages
titles = Hash.new { |hash, key| hash[key] = [] }
descriptions = Hash.new { |hash, key| hash[key] = [] }
Dir.glob("#{SITE}/**/*.html").each do |file|
  html = File.read(file, encoding: "utf-8")
  page = file.delete_prefix(SITE)
  problem "#{page} contains a Liquid error" if html.include?("Liquid error")

  canonical = html[/<link rel="canonical" href="(.*?)"/, 1]
  if canonical && (path = site_path(CGI.unescapeHTML(canonical))) && !built?(path)
    problem "#{page} names #{canonical} as its address, which doesn't exist"
  end

  html.scan(%r{<script type="application/ld\+json">(.*?)</script>}m) do |(facts)|
    JSON.parse(facts)
  rescue JSON::ParserError => error
    problem "#{page} has structured data that can't be read: #{error.message[0, 100]}"
  end

  # What follows is about pages that show up in results.
  next if html.include?('http-equiv="refresh"') || html.include?('name="robots" content="noindex"') ||
          !listed.include?(CGI.unescapeHTML(canonical.to_s))

  # Posts that only embed a project share its canonical and aren't listed.
  title = CGI.unescapeHTML(html[%r{<title>(.*?)</title>}m, 1].to_s)
  description = html[/<meta name="description" content="(.*?)"/m, 1].to_s
  own_address = site_path(CGI.unescapeHTML(canonical))
  next unless page.delete_suffix(".html").delete_suffix("index") == own_address

  titles[title] << page
  descriptions[description] << page
  note "#{page} has a title of #{title.size} characters: #{title}" if title.size > TITLE_LENGTH
  headings = html.gsub(/<!--.*?-->|<script.*?<\/script>/m, "").scan(/<h1[\s>]/).size
  note "#{page} has #{headings} main headings (h1)" if headings.zero?
  without_alt = html.gsub(/<script.*?<\/script>/m, "").scan(/<img\b[^>]*>/m).count { |tag| tag !~ /\balt=/ }
  note "#{page} has #{without_alt} pictures without alt text" if without_alt.positive?
end
titles.each { |title, pages| note "Same title on #{pages.join(', ')}: #{title}" if pages.size > 1 }
descriptions.each { |text, pages| note "Same description on #{pages.join(', ')}: #{text}" if pages.size > 1 }

# Addresses that are live now and would be gone
unless ARGV.include?("--offline")
  begin
    response = Net::HTTP.get_response(URI(LIVE_SITEMAP))
    if response.is_a?(Net::HTTPSuccess)
      sitemap_addresses(response.body).each do |address|
        path = site_path(address)
        next if built?(path) || redirected.include?(path)

        problem "#{address} is live and would be gone. Add a line to legacy_redirects in _config.yml:\n" \
                "           #{path}: /its/new/address"
      end
    else
      note "#{LIVE_SITEMAP} answered #{response.code}, so lost addresses weren't checked"
    end
  rescue SocketError, SystemCallError, Net::OpenTimeout, OpenSSL::SSL::SSLError => error
    note "No connection (#{error.class}), so lost addresses weren't checked"
  end
end

puts "#{listed.size} pages listed, #{redirects.size} redirects, #{$problems} problems"
exit($problems.zero? ? 0 : 1)

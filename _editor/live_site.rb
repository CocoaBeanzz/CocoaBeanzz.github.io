# The whole site held in memory. A page is rendered when it is asked for, with
# the same layouts and plugins as the real build, and nothing is written to
# _site.
require "jekyll"
require_relative "article_file"

class LiveSite
  # Files whose change means reading the site again. The body of an article is
  # the exception, that is read from disk every time it is shown.
  WATCHED = "{_config.yml,_data,_includes,_layouts,_posts,_projects,_sass,pages,assets}{,/**/*}".freeze
  PICTURES = "docs/assets/**/*.*".freeze # by name only, there are too many to ask about each

  def initialize(folder)
    @folder = folder
    @lock = Monitor.new # Jekyll renders one page at a time
    load_site
  end

  # Reads the site again if a file was changed, added or removed.
  def refresh
    @lock.synchronize { load_site if snapshot != @snapshot }
  end

  def articles
    @site.posts.docs + @site.collections["projects"].docs
  end

  # An article by its path in the repository. Only files Jekyll itself read as
  # articles can be found, so no other file is ever within reach.
  def article(path)
    articles.find { |doc| relative_path(doc) == path }
  end

  def relative_path(doc)
    doc.path.delete_prefix("#{@site.source}/")
  end

  # The page, article or static file at an address, or nil.
  def at(address)
    @by_address[tidy(address)]
  end

  # An article with block markers. With `part` and `text` it is shown as if
  # that part had been changed (see ArticleFile#replace for `part`).
  def render_article(doc, part: nil, text: nil)
    @lock.synchronize do
      file = part == "all" ? ArticleFile.new(text) : ArticleFile.read(doc.path)
      saved_content = doc.content
      saved_data = doc.data.dup
      begin
        try_front_matter(doc, file, part == "front" ? text : file.front_text) if %w[front all].include?(part)
        doc.content = part.is_a?(Integer) ? file.marked_body(part, text) : file.marked_body
        [render(doc), file]
      ensure
        doc.content = saved_content
        doc.data.replace(saved_data)
      end
    end
  end

  # Any other page. It only changes when the site is read again.
  def render_page(page)
    @lock.synchronize { @rendered[page] ||= render(page) }
  end

  # Call after saving the body of an article, which needs no new reading.
  def note_saved(doc)
    @lock.synchronize { @snapshot[doc.path.delete_prefix("#{@folder}/")] = File.mtime(doc.path) }
  end

  # Call after adding a picture, by its path in the repository. Same reason.
  def note_picture(path)
    @lock.synchronize do
      picture = Jekyll::StaticFile.new(@site, @folder, "/#{File.dirname(path)}", File.basename(path))
      @site.static_files << picture
      @by_address[tidy(picture.url)] = picture
      @snapshot[path] = nil
    end
  end

  # The small copies that pages rendered so far asked for and didn't find, for
  # pictures under `folder` ("/docs/assets/images/posts/"). Lines as
  # scripts/make_thumbs.py reads them. Each is handed out once.
  def take_wanted_copies(folder)
    @lock.synchronize do
      lines = Jekyll::Thumbs.wanted.select { |line| line.split("\t")[1].start_with?(folder) }
      lines.each { |line| Jekyll::Thumbs.wanted.delete(line) }
    end
  end

  private

  def load_site
    before = snapshot # taken first, so a change during the reading isn't missed
    site = Jekyll::Site.new(Jekyll.configuration(
      "source" => @folder, "quiet" => true,
      "url" => "",            # links stay on whatever address the phone used
      "unpublished" => true   # articles with `published: false` are shown here
    ))
    site.reset
    site.read
    site.generate
    @site = site
    @snapshot = before
    @rendered = {}
    items = site.static_files + site.pages + articles
    @by_address = items.to_h { |item| [tidy(item.url), item] }
  end

  def snapshot
    files = Dir.glob(WATCHED, base: @folder).filter_map do |path|
      file = File.stat(File.join(@folder, path))
      [path, file.mtime] if file.file?
    end
    files.to_h.merge(Dir.glob(PICTURES, base: @folder).to_h { |path| [path, nil] })
  end

  def tidy(address)
    # Unescaped and without /index.html, .html or a closing slash.
    path = Jekyll::URL.unescape_path(address).force_encoding("UTF-8")
    path.sub(%r{(?:/index)?\.html\z}, "").sub(%r{/index\z}, "").chomp("/")
  end

  def render(item)
    Jekyll::Renderer.new(@site, item, @site.site_payload).run
  end

  def try_front_matter(doc, file, text)
    old_names = ArticleFile.read(doc.path).front_data.keys
    data = part_data(file, text)
    Jekyll::PartialDate.read_all(data)
    data["date"] = Jekyll::Utils.parse_date(data["date"].to_s) if data["date"]
    old_names.each { |name| doc.data.delete(name) }
    doc.data["date"] = Time.now unless data["date"]
    doc.data.merge!(data)
  end

  def part_data(file, text)
    text == file.front_text ? file.front_data : ArticleFile.new("---\n#{text}\n---\n").front_data
  end
end

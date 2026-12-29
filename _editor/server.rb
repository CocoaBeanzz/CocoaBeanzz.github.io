# The article editor: the site as it is on this computer, with every article
# editable in place. Start it with run_editor.bat, in this folder. How to use it is in
# docs/dev/writing.md, "Writing on a phone".
#
#   server.rb        this file, addresses and saving
#   live_site.rb     renders pages with Jekyll, without building _site
#   article_file.rb  cuts an article into blocks and puts a changed one back
#   editor.js, .css  what runs on the page
#   articles.html    the list of articles at /write/
#   test.rb          run after changing any of the above
#
# It listens to this computer only. A phone reaches it through Tailscale,
# which passes on only the devices in the same account. It never commits, pushes or deletes.
require "webrick"
require "json"
require "erb"
require "fileutils"
require "socket"
require_relative "live_site"

# ---- Settings -------------------------------------------------------------

PORT = 4100
FOLDER = File.expand_path("..", __dir__)

# Every save first copies the file as it was to
# <BACKUPS>/<path of the article>/<date and time>.md. Clear it out by hand.
BACKUPS = File.join(FOLDER, ".article-backups")

# Pictures added in the editor go to <PICTURES>/<name of the article>/.
PICTURES = "docs/assets/images/posts".freeze
LARGEST_PICTURE = 25_000_000 # bytes. The phone shrinks photos before sending.

RECENT = 20 # how many articles /write/ lists besides the drafts

# What a new post starts with. %{title} and %{date} are filled in.
NEW_POST = <<~POST.freeze
  ---
  title: %{title}
  date: %{date}
  tags: []
  description: ""
  published: false   # a draft. Delete this line to let it go live.
  ---

  Start writing here.
POST

# ---------------------------------------------------------------------------

# A message for the writer, shown in the editor.
class Refused < StandardError; end

class Editor < WEBrick::HTTPServlet::AbstractServlet
  # Addresses the editor answers to. Without this check, any website open in a
  # browser on this computer could point a name of its own at it.
  KNOWN_HOSTS = ["localhost", "127.0.0.1", Socket.gethostname.downcase, /\A[\w.-]+\.ts\.net\z/].freeze
  OWN_FILES = %w[editor.js editor.css].freeze
  SAVING = Mutex.new
  # How each kind of picture starts. The name it was sent with proves nothing.
  PICTURE_KINDS = { "jpg" => /\A\xFF\xD8\xFF/n, "png" => /\A\x89PNG\r\n/n, "gif" => /\AGIF8/n }.freeze

  def initialize(server, live)
    super(server)
    @live = live
  end

  def do_GET(request, response)
    check_host(request)
    path = request.path
    case path
    when "/write", "/write/" then send_html(response, article_list)
    when %r{\A/write/(#{OWN_FILES.map { |name| Regexp.escape(name) }.join('|')})\z}
      send_file(request, response, File.join(__dir__, Regexp.last_match(1)))
    when "/write/versions" then send_json(response, versions(request.query["path"].to_s.dup.force_encoding("UTF-8")))
    else show(request, response, path)
    end
  end

  def do_POST(request, response)
    check_host(request)
    # A page on another site can't send this header without asking first.
    raise WEBrick::HTTPStatus::Forbidden unless request["X-Write"] == "1"

    return send_json(response, add_picture(request)) if request.path == "/write/picture"

    asked = JSON.parse(request.body.to_s.dup.force_encoding("UTF-8"))
    answer = case request.path
             when "/write/preview" then preview(asked)
             when "/write/save" then save(asked)
             when "/write/new" then new_post(asked)
             else raise WEBrick::HTTPStatus::NotFound
             end
    send_json(response, answer)
  rescue WEBrick::HTTPStatus::Status
    raise
  rescue StandardError => e
    # Half-typed Liquid and front matter end up here all the time, and so does
    # a file that can't be written. The editor shows the message.
    response.status = 422
    send_json(response, { "problem" => e.message })
  end

  private

  def check_host(request)
    host = request.host.to_s.downcase
    raise WEBrick::HTTPStatus::Forbidden unless KNOWN_HOSTS.any? { |known| known === host }
  end

  # ---- Pages ----

  def show(request, response, path)
    found = @live.at(path)
    unless found.is_a?(Jekyll::StaticFile)
      @live.refresh
      found = @live.at(path)
    end
    case found
    when nil then raise WEBrick::HTTPStatus::NotFound
    when Jekyll::StaticFile then send_file(request, response, found.path)
    when Jekyll::Document then send_html(response, editable(found))
    else
      type = WEBrick::HTTPUtils.mime_type(found.destination("/"), WEBrick::HTTPUtils::DefaultMimeTypes)
      type = "text/html" if type == "application/octet-stream"
      send_text(response, @live.render_page(found), type)
    end
  end

  def editable(doc)
    html, file = @live.render_article(doc)
    article = {
      path: @live.relative_path(doc),
      front: file.front_text,
      blocks: file.blocks.map(&:text),
      all: file.whole_text
    }
    # In a <script>, "<" could end it early.
    html.sub("</body>") do
      %(<link rel="stylesheet" href="/write/editor.css">\n) +
        %(<script type="application/json" id="write-article">#{JSON.generate(article).gsub('<', '\u003c')}</script>\n) +
        %(<script src="/write/editor.js"></script>\n</body>)
    end
  end

  def article_list
    @live.refresh
    drafts, live = @live.articles.sort_by { |doc| -File.mtime(doc.path).to_i }.partition { |doc| doc.data["published"] == false }
    recent = live.first(RECENT)
    departments = Dir.children(File.join(FOLDER, "_posts")).select { |name| File.directory?(File.join(FOLDER, "_posts", name)) }.sort
    ERB.new(File.read(File.join(__dir__, "articles.html"), encoding: "UTF-8"), trim_mode: "-").result(binding)
  end

  # ---- Actions ----

  def article(asked)
    @live.article(asked["path"]) || raise(Refused, "This article isn't there any more.")
  end

  def preview(asked)
    html, = @live.render_article(article(asked), part: asked["part"], text: asked["text"])
    { "article" => html[%r{<article class="prose.*</article>}m] }
  end

  def save(asked)
    doc = article(asked)
    SAVING.synchronize do
      # Rendered once as it would be saved, so that nothing that breaks the
      # site's build gets into the file.
      file = ArticleFile.read(doc.path)
      changed = file.replace(asked["part"], asked["original"], asked["text"])
      raise Refused, "This part was changed on the PC in the meantime. Copy your text, then reload the page." unless changed

      @live.render_article(doc, part: "all", text: changed)
      if changed != file.raw
        back_up(doc)
        write(doc.path, changed)
        @live.note_saved(doc) if ArticleFile.new(changed).front_text == file.front_text
      end
    end
    make_small_copies
    { "saved" => true }
  end

  # The picture is the body of the request, the article's `path` and the
  # file's `name` are in the address.
  def add_picture(request)
    asked = URI.decode_www_form(request.query_string.to_s).to_h
    doc = article(asked)
    picture = request.body.to_s
    raise Refused, "The picture is too large." if picture.bytesize > LARGEST_PICTURE

    kind, = PICTURE_KINDS.find { |_, start| picture.b =~ start }
    raise Refused, "Only JPEG, PNG and GIF pictures can be added." unless kind
    # Photos say where they were taken, and everything here ends up public.
    # The phone has taken that out already. This makes sure of it.
    raise Refused, "The picture still has its camera details, so it wasn't added." if picture.b =~ /Exif\0\0|eXIf|http:\/\/ns\.adobe\.com\/xap/n

    folder = "#{PICTURES}/#{file_name(File.basename(doc.url))}"
    FileUtils.mkdir_p(File.join(FOLDER, folder))
    path = write_unused(folder, file_name(File.basename(asked["name"].to_s, ".*")), kind, picture)
    @live.note_picture(path)
    { "address" => "/#{path}" }
  end

  # photo.jpg, or photo-2.jpg if that is taken. EXCL: fails if the file exists.
  def write_unused(folder, name, kind, content)
    name = "picture" if name.empty?
    (1..).each do |number|
      path = "#{folder}/#{name}#{"-#{number}" if number > 1}.#{kind}"
      File.open(File.join(FOLDER, path), File::WRONLY | File::CREAT | File::EXCL | File::BINARY) { |file| file.write(content) }
      return path
    rescue Errno::EEXIST
      next
    end
  end

  # Runs scripts/make_thumbs.py for the pictures added here, without keeping
  # the phone waiting. If it fails the pages show the originals.
  def make_small_copies
    wanted = @live.take_wanted_copies("/#{PICTURES}/")
    return if wanted.empty?

    Thread.new do
      list = File.join(BACKUPS, "copies-wanted-#{Time.now.strftime('%s%L')}.txt")
      FileUtils.mkdir_p(BACKUPS)
      File.write(list, wanted.join("\n"))
      if system("python", File.join(FOLDER, "scripts/make_thumbs.py"), list)
        wanted.each { |line| @live.note_picture(line.split("\t").last.delete_prefix("/")) }
      else
        warn "The small copies of new pictures weren't made. Run: python scripts/make_thumbs.py"
      end
    ensure
      File.delete(list) if File.exist?(list)
    end
  end

  # Letters, numbers and dashes only.
  def file_name(words)
    words.gsub(/['’]/, "").gsub(/[^\p{L}\p{N}]+/, "-").gsub(/\A-|-\z/, "")
  end

  def new_post(asked)
    title = asked["title"].to_s.strip
    raise Refused, "The post needs a title." if title.empty?

    folder = File.join(FOLDER, "_posts", File.basename(asked["department"].to_s))
    raise Refused, "There is no such department." unless File.directory?(folder) && !asked["department"].to_s.empty?

    today = Time.now.strftime("%Y-%m-%d")
    name = file_name(title)
    raise Refused, "The title needs a letter or a number." if name.empty?

    path = File.join(folder, "#{today}-#{name}.md")
    # EXCL: fails if the file exists, so a post is never written over another.
    File.open(path, File::WRONLY | File::CREAT | File::EXCL | File::BINARY) do |file|
      file.write(format(NEW_POST, title: JSON.generate(title), date: today))
    end
    @live.refresh
    { "address" => @live.article(path.delete_prefix("#{FOLDER}/")).url }
  rescue Errno::EEXIST
    raise Refused, "There is already a post with this title today."
  end

  # Newest first, with their text.
  def versions(path)
    doc = @live.article(path) || raise(WEBrick::HTTPStatus::NotFound)
    Dir.children(backup_folder(doc)).sort.reverse.first(30).map do |name|
      { "saved" => name.delete_suffix(File.extname(name)), "text" => ArticleFile.read(File.join(backup_folder(doc), name)).whole_text }
    end
  rescue Errno::ENOENT
    [] # never saved here
  end

  def backup_folder(doc)
    File.join(BACKUPS, @live.relative_path(doc))
  end

  def back_up(doc)
    folder = backup_folder(doc)
    FileUtils.mkdir_p(folder)
    copy = File.join(folder, "#{Time.now.strftime('%Y-%m-%d %H.%M.%S.%L')}#{File.extname(doc.path)}")
    raise Refused, "The backup copy couldn't be made, so nothing was saved. Try again." if File.exist?(copy)

    FileUtils.cp(doc.path, copy)
  end

  # Written beside the backups and moved into place, so a power cut can't
  # leave half an article.
  def write(path, text)
    unfinished = File.join(BACKUPS, "unfinished-#{Process.pid}")
    File.binwrite(unfinished, text)
    File.rename(unfinished, path)
  end

  # ---- Answers ----

  def send_html(response, html)
    send_text(response, html, "text/html")
  end

  def send_text(response, text, type)
    response["Content-Type"] = "#{type}; charset=utf-8"
    response["Cache-Control"] = "no-cache"
    response.body = text
  end

  def send_json(response, answer)
    send_text(response, JSON.generate(answer), "application/json")
  end

  # WEBrick's own handler, which can send part of a file. Videos need that.
  def send_file(request, response, path)
    WEBrick::HTTPServlet::DefaultFileHandler.new(@server, path).do_GET(request, response)
    # Pictures don't change under the same name often. Asking about each one
    # on every page is slow over a phone connection.
    response["Cache-Control"] = path.start_with?(File.join(FOLDER, "docs/assets")) ? "max-age=86400" : "no-cache"
  end
end

if $PROGRAM_NAME == __FILE__
  Jekyll.logger.log_level = :error
  puts "Reading the site..."
  server = WEBrick::HTTPServer.new(Port: PORT, BindAddress: "127.0.0.1", AccessLog: [],
                                   Logger: WEBrick::Log.new($stderr, WEBrick::Log::WARN))
  server.mount("/", Editor, LiveSite.new(FOLDER))
  trap("INT") { server.shutdown }
  puts "Article editor: http://localhost:#{PORT}/write/   (Ctrl+C stops it)"
  server.start
end

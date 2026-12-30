# Gives every page the one address search engines should list it under.
#
# The same build is served twice: kaud.io/dev/blog/x and dev.kaud.io/blog/x
# (cloudflare/section-proxy/worker.js). Left alone, search engines see two
# copies of everything and split its ranking between them. The department's
# subdomain is the address we want listed, so this plugin works it out for
# the canonical link, the sitemap, the feeds and the redirects.
#
#     {{ page.url | public_url }}     /dev/blog/x  ->  https://dev.kaud.io/blog/x
#
# On the local server addresses stay http://localhost:4000/dev/blog/x, since
# there are no subdomains there.
#
# It also sets `canonical_path` on every page: its own address, or for a post
# that only embeds a project page, the address of that project. Those posts
# hold the same text as the project, and only one of the two gets listed.
module Jekyll
  module PublicAddress
    # A post whose whole body is {% include elements/project.html name="..." %}
    ONLY_EMBEDS_PROJECT = /\A\s*\{%-?\s*include elements\/project\.html name="([^"]+)"\s*-?%\}\s*\z/

    def self.of(site, path)
      return path unless path.start_with?("/")

      # Cloudflare Pages serves x.html at /x and redirects the longer form.
      path = path.sub(%r{/index\.html\z}, "/").delete_suffix(".html")
      base = site.config["url"]
      host = base.to_s.delete_prefix("https://")
      section = path[%r{\A/([^/]+)/}, 1]
      departments = (site.data["sections"] || []).map { |entry| entry["id"] }

      # The local server's address starts with http://, so it never matches.
      return base + path unless base.to_s.start_with?("https://") && departments.include?(section)

      "https://#{section}.#{host}#{path.delete_prefix("/#{section}")}"
    end

    def public_url(path)
      PublicAddress.of(@context.registers[:site], path.to_s)
    end
  end

  class CanonicalPathGenerator < Generator
    safe true

    def generate(site)
      projects = site.collections["projects"].docs
      project_urls = projects.to_h { |project| [project.data["name"], project.url] }

      (site.pages + projects).each { |page| page.data["canonical_path"] = page.url }
      site.posts.docs.each do |post|
        embedded = post.content[PublicAddress::ONLY_EMBEDS_PROJECT, 1]
        post.data["canonical_path"] = project_urls[embedded] || post.url
      end
    end
  end
end

Liquid::Template.register_filter(Jekyll::PublicAddress)

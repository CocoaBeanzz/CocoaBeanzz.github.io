# Draws a tour as a circuit trace: a node per city, joined in the order they
# were played by lines that turn at 45 degrees.
#
#     {{ tour_posts | tour_route }}            beside the dates of a tour, moved
#                                              by assets/js/tour-route.js
#     {{ tour_posts | tour_stop: page.url }}   on the page of one show, lit up to
#                                              there, with every city a link
#
# Both return an <svg>, or nothing for fewer than MIN_STOPS known cities.
# Coordinates come from _data/cities.yml. Styled in _sass/_shows.scss.
module TourRoute
  MIN_STOPS = 4
  MARGIN = 14.0
  # A degree of longitude is shorter than one of latitude. This is the ratio
  # in the middle of the US.
  LONGITUDE_SQUEEZE = 0.79

  def tour_route(posts)
    stops = tour_stops(posts, 300.0)
    return "" if stops.size < MIN_STOPS

    height = stops.first[:height]

    # data-row says which row of the list a node belongs to, since a city
    # without coordinates leaves a gap in the count.
    nodes = stops.map do |stop|
      %(<circle cx="#{stop[:x]}" cy="#{stop[:y]}" r="2.6" data-row="#{stop[:row]}" data-city="#{stop[:name]}" data-place="#{place_label(stop)}"/>)
    end
    %(<svg class="tour-route" viewBox="0 0 300 #{height + 12}" aria-hidden="true" data-tour-route data-height="#{height}">) +
      %(<g class="tour-route-grid">#{map_grid(stops, 300, height)}</g>) +
      %(<g class="tour-route-legs">#{tour_legs(stops).join}</g><g class="tour-route-nodes">#{nodes.join}</g></svg>)
  end

  def tour_stop(posts, url)
    width = 640.0
    stops = tour_stops(posts, width)
    here = stops.index { |stop| stop[:post].url == url }
    return "" if here.nil? || stops.size < MIN_STOPS

    baseurl = @context.registers[:site].config["baseurl"]
    legs = tour_legs(stops)
    # The stop itself is drawn last, over its neighbors in the crowded east.
    links = (0...stops.size).sort_by { |index| index == here ? 1 : 0 }.map do |index|
      stop = stops[index]
      state = index == here ? "is-here" : (index < here ? "is-passed" : "")
      # Names on the right half read back toward the middle of the map.
      side = stop[:x] > width * 0.6 ? %(x="#{stop[:x] - 12}" text-anchor="end") : %(x="#{stop[:x] + 12}")
      %(<a class="#{state}" href="#{baseurl}#{stop[:post].url}"#{' aria-current="page"' if index == here}>) +
        %(<circle class="tour-stop-reach" cx="#{stop[:x]}" cy="#{stop[:y]}" r="13"/>) +
        %(<circle cx="#{stop[:x]}" cy="#{stop[:y]}" r="#{index == here ? 6 : 4}"/>) +
        %(<text #{side} y="#{stop[:y] + 5}">#{stop[:name]}</text></a>)
    end
    %(<svg class="tour-stop" viewBox="0 0 #{width.to_i} #{stops.first[:height]}" role="group" aria-label="Stops of the tour">) +
      %(<g class="tour-stop-ahead">#{legs[here..-1].join}</g><g class="tour-stop-behind">#{legs[0...here].join}</g>#{links.join}</svg>)
  end

  private

  # The posts whose city is known, placed on a map of this width.
  def tour_stops(posts, width)
    cities = @context.registers[:site].data["cities"]
    stops = posts.each_with_index.map do |post, row|
      name = post["location"].to_s.split(" | ").last.to_s.sub(/,? USA\z/, "")
      cities[name] && { post: post, row: row, name: name, latitude: cities[name][0], longitude: cities[name][1],
                        x: cities[name][1] * LONGITUDE_SQUEEZE, y: -cities[name][0] }
    end.compact
    return stops if stops.size < MIN_STOPS

    left, right = stops.map { |stop| stop[:x] }.minmax
    top, bottom = stops.map { |stop| stop[:y] }.minmax
    scale = (width - 2 * MARGIN) / (right - left)
    stops.each do |stop|
      stop[:x] = ((stop[:x] - left) * scale + MARGIN).round(1)
      stop[:y] = ((stop[:y] - top) * scale + MARGIN).round(1)
      stop[:height] = ((bottom - top) * scale + 2 * MARGIN).round
    end
  end

  # "33.45 N 112.07 W"
  def place_label(stop)
    format("%.2f N %.2f W", stop[:latitude], -stop[:longitude])
  end

  # Parallels every 5 degrees and meridians every 10, each with its number at
  # the map's edge.
  def map_grid(stops, width, height)
    west_east = stops.minmax_by { |stop| stop[:longitude] }
    south_north = stops.minmax_by { |stop| stop[:latitude] }
    # Position of any coordinate, worked out from the two outermost stops.
    x_at = ->(value) { between(value, west_east, :longitude, :x) }
    y_at = ->(value) { between(value, south_north, :latitude, :y) }

    meridians = (-180..180).step(10).map { |value| [value, x_at.(value)] }.select { |_, x| x.between?(0, width) }
    parallels = (0..80).step(5).map { |value| [value, y_at.(value)] }.select { |_, y| y.between?(0, height) }
    # A mark per degree along two edges, and a cross where two lines meet.
    degrees = (-180..180).map { |value| x_at.(value) }.select { |x| x.between?(0, width) }.map { |x| "M#{x} #{height}v-3" } +
              (0..80).map { |value| y_at.(value) }.select { |y| y.between?(0, height) }.map { |y| "M#{width} #{y}h-3" }
    crosses = meridians.product(parallels).map { |(_, x), (_, y)| "M#{(x - 2.5).round(1)} #{y}h5M#{x} #{(y - 2.5).round(1)}v5" }
    marks = %(<path class="tour-route-marks" d="#{(degrees + crosses).join}"/>)

    (meridians.map { |value, x| %(<path d="M#{x} 0V#{height}"/><text x="#{x + 2}" y="#{height + 8}">#{value.abs} W</text>) } +
      parallels.map { |value, y| %(<path d="M0 #{y}H#{width}"/><text x="0" y="#{y - 2}">#{value} N</text>) }).join + marks
  end

  def between(value, ends, degrees, pixels)
    low, high = ends
    share = (value - low[degrees]) / (high[degrees] - low[degrees]).to_f
    (low[pixels] + share * (high[pixels] - low[pixels])).round(1)
  end

  # Straight, a 45 degree step, straight again, like the traces in the
  # background artwork.
  def tour_legs(stops)
    stops.each_cons(2).map do |from, to|
      dx = to[:x] - from[:x]
      dy = to[:y] - from[:y]
      step = [dx.abs, dy.abs].min
      straight = (dx.abs - dy.abs).abs / 2
      bend = dx.abs > dy.abs ? [from[:x] + straight * (dx <=> 0), from[:y]] : [from[:x], from[:y] + straight * (dy <=> 0)]
      out = [bend[0] + step * (dx <=> 0), bend[1] + step * (dy <=> 0)]
      corners = [[from[:x], from[:y]], bend, out, [to[:x], to[:y]]]
      %(<path d="M#{corners.map { |x, y| "#{x.round(1)} #{y.round(1)}" }.join("L")}"/>)
    end
  end
end

Liquid::Template.register_filter(TourRoute)

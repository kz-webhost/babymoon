/* Kyoto saved places map. Leaflet 1.9.4 + Leaflet.markercluster 2.0.0. */
(() => {
  'use strict';
  const root = document.getElementById('places-map');
  const status = document.getElementById('map-status');
  if (!root || !status) return;
  const payload = JSON.parse(document.getElementById('map-data').textContent);
  const content = document.getElementById('map-content');
  const toggle = document.getElementById('map-toggle');
  const fitButton = document.getElementById('map-fit');
  const favoriteButton = document.getElementById('map-favorite');
  const homeButton = document.getElementById('map-home');
  const empty = document.getElementById('map-empty');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let map, clusters, favorites, fixed;
  const records = new Map(payload.places.map(place => [String(place.id), place]));
  const homeId = String(payload.landmarks.home_place_id);
  const home = records.get(homeId);
  const stations = payload.landmarks.stations;
  const stationMarkers = [];
  const markers = new Map();
  let shownIds = [], lastSignature = null;
  const text = (tag, value, className) => {
    const node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    return node;
  };
  const travelText = place => place.travel ? '도보 ' + place.travel.walk + ' · 차 ' + place.travel.drive : '';
  const homeSummary = place => travelText(place) || (place.distance ? '직선거리 약 ' + place.distance.label : '');
  const bookingText = place => (place.booking_status === 'cancelled' ? '× ' : '✓ ') + place.booking;
  function tooltip(place) {
    const box = text('div', place.name, 'travel-tooltip-name');
    if (!homeSummary(place)) return box;
    const wrap = document.createElement('div');
    wrap.append(box, text('div', '숙소에서 ' + homeSummary(place), 'travel-tooltip-time'));
    if (place.booking) wrap.append(text('div', bookingText(place), 'travel-tooltip-time'));
    return wrap;
  }
  function clusterTooltip(cluster) {
    const all = cluster.getAllChildMarkers();
    const withSummary = all.map(marker => marker.options.place).filter(place => homeSummary(place)).sort((a, b) => L.latLng(home.lat, home.lng).distanceTo([a.lat, a.lng]) - L.latLng(home.lat, home.lng).distanceTo([b.lat, b.lng]));
    if (!withSummary.length) return null;
    const limit = 6;
    const box = document.createElement('div');
    box.append(text('div', '숙소에서 거리·이동 시간', 'travel-tooltip-name'));
    const list = document.createElement('dl');
    list.className = 'travel-tooltip-list';
    for (const place of withSummary.slice(0, limit)) list.append(text('dt', place.name), text('dd', homeSummary(place)));
    box.append(list);
    const notes = [];
    if (withSummary.length > limit) notes.push('거리·시간 표시 장소 ' + (withSummary.length - limit) + '곳 더 있음');
    if (all.length > withSummary.length) notes.push('그 외 장소 ' + (all.length - withSummary.length) + '곳');
    if (notes.length) box.append(text('div', notes.join(' · '), 'travel-tooltip-more'));
    return box;
  }
  function popup(place) {
    const box = document.createElement('div');
    box.className = 'place-map-popup';
    box.append(text('h3', place.name));
    if (String(place.id) === homeId) box.append(text('p', '내 숙소 · 필터와 관계없이 고정 표시', 'popup-home'));
    if (place.preferred) box.append(text('p', '★ ' + place.preferred, 'popup-priority'));
    if (place.booking) box.append(text('p', bookingText(place), 'popup-booking' + (place.booking_status === 'cancelled' ? ' popup-booking-cancelled' : '')));
    box.append(text('p', place.group + (place.menu ? ' / ' + place.menu : ''), 'popup-category'));
    if (homeSummary(place)) box.append(text('p', '숙소에서 ' + homeSummary(place), 'popup-travel'));
    if (place.distance) box.append(text('p', '저장된 지도 지점 기준 · 실제 이동 거리는 다릅니다.', 'popup-category'));
    if (place.travel_unverified) box.append(text('p', '도보·차량 시간 미확인 · 길찾기에서 확인하세요.', 'popup-category'));
    if (place.drinks) box.append(text('p', '술·논알콜: ' + place.drinks, 'popup-drinks'));
    if (place.rating) box.append(text('p', '★ ' + place.rating.toFixed(1), 'popup-rating'));
    if (place.required) {
      const list = document.createElement('dl');
      for (const [label, value] of [['예약 필수 여부', place.required], ['예약 가능 여부', place.available], ['예약 방법', place.method]]) {
        list.append(text('dt', label), text('dd', value));
      }
      box.append(list);
    }
    const actions = document.createElement('div');
    actions.className = 'popup-actions';
    const listLink = text('a', '목록에서 보기');
    listLink.href = '#place-' + place.id;
    listLink.addEventListener('click', event => {
      event.preventDefault();
      document.querySelector('[data-view="places"]').click();
      document.getElementById('place-' + place.id).scrollIntoView({block: 'start', behavior: reduced ? 'auto' : 'smooth'});
    });
    const googleLink = text('a', 'Google 지도 열기');
    googleLink.href = place.google_url;
    googleLink.target = '_blank';
    googleLink.rel = 'noopener noreferrer';
    if (String(place.id) !== homeId) actions.append(listLink);
    actions.append(googleLink);
    if (place.distance) {
      const directionsLink = text('a', '숙소에서 길찾기');
      directionsLink.href = place.distance.directions_url;
      directionsLink.target = '_blank';
      directionsLink.rel = 'noopener noreferrer';
      actions.append(directionsLink);
    }
    if (String(place.id) === homeId) {
      const officialLink = text('a', '숙소 공식 안내');
      officialLink.href = payload.landmarks.home_official_url;
      officialLink.target = '_blank';
      officialLink.rel = 'noopener noreferrer';
      actions.append(officialLink);
    }
    box.append(actions);
    return box;
  }
  function fitResults() {
    if (!map || content.hidden) return;
    map.invalidateSize({pan: false});
    const points = shownIds.map(id => [records.get(id).lat, records.get(id).lng]);
    points.push([home.lat, home.lng], ...stations.map(station => [station.lat, station.lng]));
    map.fitBounds(L.latLngBounds(points), {padding: [48, 70], maxZoom: 16, animate: false});
  }
  function expand() {
    content.hidden = false;
    toggle.textContent = '지도 접기';
    toggle.setAttribute('aria-expanded', 'true');
    map?.invalidateSize({pan: false});
  }
  function focusPlace(id) {
    id = String(id);
    if (!map || (!shownIds.includes(id) && id !== homeId)) return;
    expand();
    document.getElementById('map-section').scrollIntoView({block: 'start', behavior: reduced ? 'auto' : 'smooth'});
    const marker = markers.get(id);
    if (records.get(id).preferred || id === homeId) {
      map.setView(marker.getLatLng(), 18, {animate: false});
      marker.openPopup();
    } else {
      clusters.zoomToShowLayer(marker, () => marker.openPopup());
    }
  }
  try {
    if (!window.L || !L.MarkerClusterGroup) throw new Error('Map library unavailable');
    map = L.map(root, {center: [35.009, 135.765], zoom: 13, maxZoom: 19, minZoom: 9, zoomControl: false, scrollWheelZoom: false, zoomAnimation: !reduced, fadeAnimation: !reduced, markerZoomAnimation: !reduced});
    L.control.zoom({zoomInTitle: '지도 확대', zoomOutTitle: '지도 축소'}).addTo(map);
    L.control.scale({imperial: false, position: 'bottomleft'}).addTo(map);
    const tiles = L.tileLayer(payload.tile_url, {maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
    let tileFailures = 0;
    tiles.on('tileerror', () => { if (++tileFailures >= 3) document.getElementById('map-tile-note').hidden = false; });
    tiles.on('tileload', () => { tileFailures = 0; document.getElementById('map-tile-note').hidden = true; });
    clusters = new L.MarkerClusterGroup({maxClusterRadius: 42, showCoverageOnHover: false, removeOutsideVisibleBounds: false, animate: false, clusterLabel: cluster => '가까운 장소 ' + cluster.getChildCount() + '곳, 확대해서 보기', iconCreateFunction: cluster => L.divIcon({className: 'place-cluster', html: '<span data-cluster-count="' + cluster.getChildCount() + '">' + cluster.getChildCount() + '</span>', iconSize: [40, 40], iconAnchor: [20, 20]})}).addTo(map);
    clusters.on('clustermouseover', event => {
      const content = clusterTooltip(event.layer);
      if (!content) return;
      const point = map.latLngToContainerPoint(event.layer.getLatLng()), size = map.getSize();
      const direction = point.x < 200 ? 'right' : point.x > size.x - 200 ? 'left' : point.y < 230 ? 'bottom' : 'top';
      const offset = {right: [20, 0], left: [-20, 0], bottom: [0, 18], top: [0, -18]}[direction];
      event.layer.bindTooltip(content, {direction, offset, className: 'travel-tooltip'}).openTooltip();
    });
    clusters.on('clustermouseout', event => event.layer.unbindTooltip());
    favorites = L.featureGroup().addTo(map);
    fixed = L.featureGroup().addTo(map);
    for (const place of payload.places) {
      const group = payload.groups[place.group];
      const isHome = String(place.id) === homeId;
      const icon = isHome ? L.divIcon({className: 'home-anchor', html: '<span class="home-dot" data-home-id="' + place.id + '">숙</span><span class="home-label">내 숙소 · 더 게이트</span>', iconSize: [154, 34], iconAnchor: [17, -29], popupAnchor: [0, 24]}) : L.divIcon({className: 'place-pin' + (place.preferred ? ' preferred-pin' : ''), html: '<span style="--pin-color:' + group.color + '" data-marker-id="' + place.id + '">' + (place.preferred ? '★' : group.symbol) + '</span>', iconSize: [32, 32], iconAnchor: [16, place.preferred ? 58 : 16], popupAnchor: [0, place.preferred ? -56 : -14]});
      const marker = L.marker([place.lat, place.lng], {icon, place, keyboard: true, zIndexOffset: place.preferred ? 1000 : 0}).bindPopup(popup(place), {maxWidth: 290, minWidth: 210, autoPanPadding: [24, 24]}).bindTooltip(tooltip(place), {direction: 'top', offset: [0, place.preferred ? -58 : -16], className: 'travel-tooltip'});
      marker.on('add', () => marker.getElement()?.setAttribute('aria-label', place.name + (homeSummary(place) ? ', 숙소에서 ' + homeSummary(place) : '') + (place.booking ? ', ' + place.booking : '')));
      markers.set(String(place.id), marker);
      if (isHome) {marker.setZIndexOffset(2000); fixed.addLayer(marker);}
    }
    for (const station of stations) {
      const icon = L.divIcon({className: 'station-anchor', html: '<span data-station-id="' + station.id + '">역</span>', iconSize: [24, 24], iconAnchor: [12, 12], popupAnchor: [0, -10]});
      const box = document.createElement('div');
      box.className = 'place-map-popup';
      box.append(text('h3', station.name), text('p', station.japanese_name), text('p', '주요 역 · 필터와 관계없이 고정 표시', 'popup-category'));
      const link = text('a', 'Google 지도에서 역 보기');
      link.href = station.google_url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      box.append(link);
      const marker = L.marker([station.lat, station.lng], {icon, title: station.name, alt: station.name, keyboard: true, zIndexOffset: 1500}).bindPopup(box, {maxWidth: 270, autoPanPadding: [24, 24]}).addTo(fixed);
      stationMarkers.push({marker, station});
    }
    let labelZoom = null;
    const updateStationLabels = () => {
      const detail = map.getZoom() >= 14;
      if (detail === labelZoom) return;
      labelZoom = detail;
      stationMarkers.forEach(({marker, station}) => {
        marker.unbindTooltip();
        marker.bindTooltip(station.name, {permanent: detail || station.always_label, direction: station.id === 'yamashina' ? 'left' : 'right', offset: station.id === 'yamashina' ? [-10, 0] : [10, 0], className: 'station-label'});
      });
    };
    map.on('zoomend', updateStationLabels);
    updateStationLabels();
    window.KyotoPlaceMap = {
      setVisible(ids) {
        ids = ids.map(String).filter(id => records.has(id)).sort((a, b) => Number(a) - Number(b));
        const signature = ids.join(',');
        if (signature === lastSignature) return;
        lastSignature = signature;
        shownIds = ids;
        map.closePopup();
        clusters.clearLayers();
        favorites.clearLayers();
        const normal = [];
        for (const id of ids) {
          if (id === homeId) continue;
          if (records.get(id).preferred) favorites.addLayer(markers.get(id));
          else normal.push(markers.get(id));
        }
        clusters.addLayers(normal);
        status.textContent = '필터 결과 ' + ids.length + '곳 / 전체 ' + records.size + '곳';
        root.dataset.placeCount = String(ids.length);
        empty.hidden = ids.length !== 0;
        fitButton.disabled = false;
        favoriteButton.hidden = !ids.some(id => records.get(id).preferred);
        for (const [name] of Object.entries(payload.groups)) {
          const count = ids.filter(id => records.get(id).group === name).length;
          const item = document.querySelector('[data-map-group="' + name + '"]');
          item.hidden = count === 0;
          item.querySelector('.map-legend-count').textContent = count;
        }
        fitResults();
      },
      focusPlace
    };
    fitButton.addEventListener('click', () => {expand(); fitResults();});
    homeButton.addEventListener('click', () => focusPlace(homeId));
    favoriteButton.addEventListener('click', () => {
      const visibleFavorites = shownIds.map(id => records.get(id)).filter(place => place.preferred);
      if (visibleFavorites.length === 1) {focusPlace(visibleFavorites[0].id); return;}
      if (!visibleFavorites.length) return;
      expand();
      document.getElementById('map-section').scrollIntoView({block: 'start', behavior: reduced ? 'auto' : 'smooth'});
      map.fitBounds(L.latLngBounds(visibleFavorites.map(place => [place.lat, place.lng])), {padding: [48, 70], maxZoom: 16, animate: false});
    });
    toggle.addEventListener('click', () => {
      if (content.hidden) {expand(); fitResults();}
      else {content.hidden = true; toggle.textContent = '지도 펼치기'; toggle.setAttribute('aria-expanded', 'false');}
    });
    document.querySelectorAll('[data-map-place]').forEach(button => button.addEventListener('click', () => focusPlace(button.dataset.mapPlace)));
  } catch (error) {
    status.textContent = '지도를 불러오지 못했습니다. 장소별 Google 지도 링크를 이용해 주세요.';
    root.hidden = true;
    fitButton.disabled = true;
    homeButton.disabled = true;
    favoriteButton.hidden = true;
    toggle.hidden = true;
    document.querySelectorAll('[data-map-place]').forEach(button => {button.hidden = true;});
    console.warn('Saved-place map could not initialize.', error);
  }
})();

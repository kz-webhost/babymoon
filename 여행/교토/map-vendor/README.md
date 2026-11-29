# Map libraries

- Leaflet 1.9.4 (stable), BSD-2-Clause: https://leafletjs.com/reference-1.9.4.html
- Leaflet.markercluster 2.0.0, MIT: https://github.com/Leaflet/Leaflet.markercluster

Pinned distribution files were obtained from the official npm registry. License notices are retained in each package directory. Markercluster uses its global build with Leaflet 1.9.4.

Background tiles are requested by the visitor browser from https://tile.openstreetmap.org/{z}/{x}/{y}.png with visible OpenStreetMap attribution and ordinary browser caching. Do not add offline tile downloads, prefetching, cache bypass, or a referrer policy that suppresses Referer. Policy: https://operations.osmfoundation.org/policies/tiles/

Place coordinates are stored in the main saved-places JSON under location, including their Google Maps source URL and checked date. The map does not request the visitor's location.

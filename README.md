# Find Flowers & Romantic Gifts Nearby

Simple single-page app that helps you (or a helpful boyfriend) find florists, gift shops, chocolates, perfume stores, and similar nearby using OpenStreetMap data.

Files added:

- `index.html` — the single-page UI (map + controls + results).
- `styles.css` — styling and responsive layout.
- `app.js` — JavaScript: map, geolocation, Nominatim geocoding, and Overpass queries.

How to run

The easiest way is to run a simple local HTTP server and open the page in your browser (some browsers restrict fetch from file://):

```bash
# from the project root
python3 -m http.server 8000
# then open http://localhost:8000 in your browser
```

Usage

- Click "Use my location" to allow geolocation (best on phone or laptop).
- Or enter an address and click "Find" to geocode and set the location.
- Choose radius and categories, then click "Search nearby".
- Results appear as markers on the map and as a list. Click a result to open directions.

Notes & data sources

- Place data is loaded from the OpenStreetMap Overpass API. Map tiles are from OpenStreetMap (Leaflet).
- This is a small demo; Overpass may rate-limit heavy usage. For production use consider caching, an API key/service, or a dedicated geocoding provider.

Privacy

- Geolocation is performed by your browser and only used locally in the page to query the Overpass API; this app does not send your location to a server operated by this repo.
# flowers
Find flowers around you

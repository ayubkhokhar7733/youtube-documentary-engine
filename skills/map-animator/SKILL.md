---
name: map-animator
description: Configures offline Natural Earth D3-geo map scenes in Remotion, including coordinate camera moves, country border glow highlights, geodesic dashed trade/flight routes, and pulsing location pins.
---

# Animated Cartography Skill (`map-animator`)

Generates zero-API-key vector map scenes using `/engine/src/components/maps/AnimatedMap.tsx` backed by offline `world-atlas/countries-110m.json`, `d3-geo`, and `topojson-client`.

## Coordinate Convention
`d3-geo` uses **`[longitude, latitude]`** order (`[east/west, north/south]`), NOT `[lat, lon]`.
- Chang'an (Xi'an): `[108.94, 34.34]`
- Dunhuang: `[94.66, 40.14]`
- Kashgar: `[75.99, 39.47]`
- Samarkand: `[66.97, 39.65]`
- Tehran / Rayy: `[51.39, 35.69]`
- Antioch: `[36.16, 36.20]`
- Constantinople (Istanbul): `[28.98, 41.01]`
- Venice: `[12.32, 45.44]`

## Storyboard `MapScene` Schema

```json
{
  "id": "eurasian-route-map",
  "type": "MapScene",
  "anchorPhrase": "stretching four thousand miles",
  "lowerThird": {
    "tag": "EURASIAN CORRIDOR",
    "title": "Chang'an to Constantinople",
    "subtitle": "Overland caravan relay network"
  },
  "sfx": [
    { "file": "map_whoosh.wav", "offsetSeconds": 0.1, "volume": 0.55 }
  ],
  "props": {
    "projection": "naturalEarth",
    "fromCenter": [96, 35],
    "toCenter": [62, 38],
    "fromZoom": 1.5,
    "toZoom": 2.35,
    "highlightedCountries": ["China", "Uzbekistan", "Turkmenistan", "Iran", "Iraq", "Turkey"],
    "routes": [
      {
        "id": "silk-trunk",
        "points": [[108.94, 34.34], [94.66, 40.14], [66.97, 39.65], [51.39, 35.69], [28.98, 41.01]],
        "color": "#f5b942",
        "dashed": true
      }
    ],
    "pins": [
      { "coordinates": [108.94, 34.34], "label": "Chang'an", "sublabel": "EASTERN TERMINUS", "appearAtProgress": 0.05 },
      { "coordinates": [66.97, 39.65], "label": "Samarkand", "sublabel": "SOGDIAN HUB", "appearAtProgress": 0.40 },
      { "coordinates": [28.98, 41.01], "label": "Constantinople", "sublabel": "WESTERN GATEWAY", "appearAtProgress": 0.72 }
    ]
  }
}
```

## Camera & Zoom Guidelines
- Keep `fromZoom` and `toZoom` between `1.0` (global view) and `3.8` (regional close-up) for `110m` Natural Earth coastline detail.
- Re-project vectors per frame via `d3-geo` `.center()` and `.scale()` (already implemented in `AnimatedMap.tsx`) rather than scaling a rasterized DOM layer.

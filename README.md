# Quetta Road Survey GIS — Interactive Parcel Map & GeoJSON Data

Interactive WebGL cadastral parcel map and WGS84 GeoJSON dataset covering **8,155 parcels** across **8 road corridors** in Quetta, Balochistan (converted from `WGS_1984_UTM_Zone_42N` / EPSG:32642).

## Direct GeoJSON & Manifest URLs (for Google AI Studio / Android App)

- **GeoJSON (jsDelivr CDN — recommended, fast + CORS-ready):**
  `https://cdn.jsdelivr.net/gh/panezai/quetta-road-survey-gis@main/data/roads_gis_data.geojson`
- **GeoJSON (GitHub Raw):**
  `https://raw.githubusercontent.com/panezai/quetta-road-survey-gis/main/data/roads_gis_data.geojson`
- **Version Manifest (`manifest.json`):**
  `https://raw.githubusercontent.com/panezai/quetta-road-survey-gis/main/data/manifest.json`
- **Live Interactive Map (GitHub Pages):**
  `https://panezai.github.io/quetta-road-survey-gis/`

## Dataset Summary

- **Parcels:** 8,155 polygons (4.97 km² total area)
- **Districts:** Quetta East (6,481), Quetta West (1,674)
- **Tehsils:** Brewery (6,469), Saddar (1,051), Sariab (385), City (250)
- **Road Corridors:** Sabzal Road, Spini Road, Sariab Road, Airport Road, Samungli Road, Link Badini Road, Zarghoon Road, Link Shahwani Road
- **Attributes:** `Unique_ID`, `OBJECTID`, `parcel_id`, `Shp_Len`, `Shp_Area`, `District`, `Tehsil`, `Road_Name`, plus 7 road survey fields (`shop_name`, `Buld_Type`, `Buld_Usage`, `Devept_Sat`, `Approval_s`, `Parking`, `Rod_Dist`).

## Updating GIS Boundaries

1. Replace the local shapefile (`Roads GIS data.shp` / `.dbf` / `.prj`) and run:
   ```bash
   python convert_shapefile.py
   ```
2. Increment `"version"` in `data/manifest.json`.
3. Commit and push to `main`:
   ```bash
   git add data/roads_gis_data.geojson data/roads_data.js data/manifest.json
   git commit -m "Update GIS parcel boundaries"
   git push
   ```

"""
Convert 'Roads GIS data.shp' + '.dbf' (WGS84 UTM Zone 42N, EPSG:32642)
into WGS84 (EPSG:4326) GeoJSON and a JS wrapper for offline/file:// usage.
Pure Python standard library implementation (no external dependencies required).
"""

import json
import math
import os
import struct

WORKSPACE = os.path.dirname(os.path.abspath(__file__))
SHP_PATH = os.path.join(WORKSPACE, "Roads GIS data.shp")
DBF_PATH = os.path.join(WORKSPACE, "Roads GIS data.dbf")
OUT_DIR = os.path.join(WORKSPACE, "data")
GEOJSON_PATH = os.path.join(OUT_DIR, "roads_gis_data.geojson")
JS_PATH = os.path.join(OUT_DIR, "roads_data.js")


def utm42n_to_lonlat(easting: float, northing: float) -> list[float]:
    """Exact WGS84 UTM Zone 42N (EPSG:32642) -> [lon, lat] (EPSG:4326)."""
    a = 6378137.0
    f = 1.0 / 298.257223563
    e2 = f * (2.0 - f)
    e1 = (1.0 - math.sqrt(1.0 - e2)) / (1.0 + math.sqrt(1.0 - e2))
    k0 = 0.9996
    lon0 = math.radians(69.0)  # UTM Zone 42 central meridian

    x = easting - 500000.0
    y = northing

    M = y / k0
    mu = M / (a * (1.0 - e2 / 4.0 - 3.0 * e2 * e2 / 64.0 - 5.0 * e2 * e2 * e2 / 256.0))

    phi1 = (
        mu
        + (3.0 * e1 / 2.0 - 27.0 * (e1 ** 3) / 32.0) * math.sin(2.0 * mu)
        + (21.0 * (e1 ** 2) / 16.0 - 55.0 * (e1 ** 4) / 32.0) * math.sin(4.0 * mu)
        + (151.0 * (e1 ** 3) / 96.0) * math.sin(6.0 * mu)
        + (1097.0 * (e1 ** 4) / 512.0) * math.sin(8.0 * mu)
    )

    ep2 = e2 / (1.0 - e2)
    sin_p = math.sin(phi1)
    cos_p = math.cos(phi1)
    tan_p = math.tan(phi1)

    C1 = ep2 * cos_p * cos_p
    T1 = tan_p * tan_p
    N1 = a / math.sqrt(1.0 - e2 * sin_p * sin_p)
    R1 = a * (1.0 - e2) / ((1.0 - e2 * sin_p * sin_p) ** 1.5)
    D = x / (N1 * k0)

    lat = phi1 - (N1 * tan_p / R1) * (
        (D ** 2) / 2.0
        - (5.0 + 3.0 * T1 + 10.0 * C1 - 4.0 * C1 * C1 - 9.0 * ep2) * (D ** 4) / 24.0
        + (61.0 + 90.0 * T1 + 298.0 * C1 + 45.0 * T1 * T1 - 252.0 * ep2 - 3.0 * C1 * C1) * (D ** 6) / 720.0
    )
    lon = lon0 + (
        D
        - (1.0 + 2.0 * T1 + C1) * (D ** 3) / 6.0
        + (5.0 - 2.0 * C1 + 28.0 * T1 - 3.0 * C1 * C1 + 8.0 * ep2 + 24.0 * T1 * T1) * (D ** 5) / 120.0
    ) / cos_p

    return [round(math.degrees(lon), 6), round(math.degrees(lat), 6)]


def signed_area(ring_xy: list[tuple[float, float]]) -> float:
    """Shoelace signed area. Positive = CCW, Negative = CW in Cartesian (X,Y)."""
    area = 0.0
    n = len(ring_xy)
    for i in range(n - 1):
        x1, y1 = ring_xy[i]
        x2, y2 = ring_xy[i + 1]
        area += x1 * y2 - x2 * y1
    return 0.5 * area


def point_in_ring(pt: tuple[float, float], ring: list[tuple[float, float]]) -> bool:
    """Ray-casting point-in-polygon check."""
    x, y = pt
    inside = False
    n = len(ring)
    for i in range(n - 1):
        x1, y1 = ring[i]
        x2, y2 = ring[i + 1]
        if ((y1 > y) != (y2 > y)) and (x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-15) + x1):
            inside = not inside
    return inside


def read_dbf(path: str) -> list[dict]:
    with open(path, "rb") as f:
        hdr = f.read(32)
        num_rec, hdr_len, rec_len = struct.unpack("<IHH", hdr[4:12])
        fields = []
        while True:
            fd = f.read(32)
            if not fd or fd[0] == 0x0D:
                break
            name = fd[0:11].split(b"\x00", 1)[0].decode("utf-8", errors="replace")
            ftype = chr(fd[11])
            flen = fd[16]
            fdec = fd[17]
            fields.append((name, ftype, flen, fdec))

        f.seek(hdr_len)
        records = []
        for _ in range(num_rec):
            raw = f.read(rec_len)
            if not raw or len(raw) < rec_len:
                break
            if raw[0:1] == b"*":
                continue
            pos = 1
            row = {}
            for fn, ft, fl, fdec in fields:
                val = raw[pos : pos + fl].decode("utf-8", errors="replace").strip()
                pos += fl
                if ft in ("N", "F") and val != "":
                    if fdec == 0:
                        try:
                            row[fn] = int(val)
                        except ValueError:
                            row[fn] = float(val)
                    else:
                        row[fn] = round(float(val), 2)
                else:
                    row[fn] = val
            records.append(row)
        return records


def read_shp_polygons(path: str) -> tuple[list[dict], list[float]]:
    geoms = []
    min_lon, min_lat = 180.0, 90.0
    max_lon, max_lat = -180.0, -90.0

    with open(path, "rb") as f:
        f.read(100)  # skip header
        while True:
            rh = f.read(8)
            if not rh or len(rh) < 8:
                break
            _rnum, rlen = struct.unpack(">ii", rh)
            content = f.read(rlen * 2)
            stype, = struct.unpack("<i", content[0:4])
            if stype != 5:
                geoms.append(None)
                continue

            nparts, npts = struct.unpack("<ii", content[36:44])
            parts = list(struct.unpack(f"<{nparts}i", content[44 : 44 + 4 * nparts]))
            pts_offset = 44 + 4 * nparts
            raw_pts = struct.unpack(f"<{2 * npts}d", content[pts_offset : pts_offset + 16 * npts])
            xy_pts = [(raw_pts[2 * i], raw_pts[2 * i + 1]) for i in range(npts)]

            rings_xy = []
            for p_idx in range(nparts):
                start = parts[p_idx]
                end = parts[p_idx + 1] if p_idx + 1 < nparts else npts
                ring = xy_pts[start:end]
                if len(ring) >= 3:
                    if ring[0] != ring[-1]:
                        ring = list(ring) + [ring[0]]
                    rings_xy.append(ring)

            # Separate outer rings (CW in ESRI -> area < 0) and holes (CCW in ESRI -> area > 0)
            outers = []
            holes = []
            for r in rings_xy:
                sa = signed_area(r)
                if sa <= 0:
                    outers.append((r, abs(sa)))
                else:
                    holes.append(r)

            # Fallback if degenerate orientation
            if not outers and holes:
                outers = [(r, abs(signed_area(r))) for r in holes]
                holes = []

            # Sort outers largest first for hole assignment
            outers.sort(key=lambda x: x[1], reverse=True)
            poly_groups = [[o[0]] for o in outers]

            for h in holes:
                assigned = False
                test_pt = h[0]
                for idx, (o_ring, _) in enumerate(outers):
                    if point_in_ring(test_pt, o_ring):
                        poly_groups[idx].append(h)
                        assigned = True
                        break
                if not assigned:
                    poly_groups.append([h])

            # Convert UTM rings to GeoJSON [lon, lat] with RFC 7946 winding:
            # outer = CCW (reverse of ESRI CW), hole = CW (reverse of ESRI CCW)
            geojson_polys = []
            for grp in poly_groups:
                g_rings = []
                for r_idx, r in enumerate(grp):
                    # Ensure RFC 7946 orientation
                    sa = signed_area(r)
                    ordered = list(reversed(r)) if (r_idx == 0 and sa < 0) or (r_idx > 0 and sa > 0) else list(r)
                    coords = []
                    for x, y in ordered:
                        ll = utm42n_to_lonlat(x, y)
                        if ll[0] < min_lon: min_lon = ll[0]
                        if ll[0] > max_lon: max_lon = ll[0]
                        if ll[1] < min_lat: min_lat = ll[1]
                        if ll[1] > max_lat: max_lat = ll[1]
                        coords.append(ll)
                    g_rings.append(coords)
                geojson_polys.append(g_rings)

            if len(geojson_polys) == 1:
                geoms.append({"type": "Polygon", "coordinates": geojson_polys[0]})
            else:
                geoms.append({"type": "MultiPolygon", "coordinates": geojson_polys})

    return geoms, [min_lon, min_lat, max_lon, max_lat]


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    records = read_dbf(DBF_PATH)
    geoms, bbox = read_shp_polygons(SHP_PATH)
    assert len(records) == len(geoms), f"Mismatch: {len(records)} DBF vs {len(geoms)} SHP"

    features = []
    multipoly_count = 0
    hole_count = 0
    for idx, (rec, geom) in enumerate(zip(records, geoms)):
        if geom is None:
            continue
        if geom["type"] == "MultiPolygon":
            multipoly_count += 1
        elif len(geom["coordinates"]) > 1:
            hole_count += 1

        # Compute simple centroid bbox center for quick fly-to / Google Maps link
        all_coords = (
            geom["coordinates"][0]
            if geom["type"] == "Polygon"
            else geom["coordinates"][0][0]
        )
        lons = [c[0] for c in all_coords]
        lats = [c[1] for c in all_coords]
        cx = round((min(lons) + max(lons)) / 2.0, 6)
        cy = round((min(lats) + max(lats)) / 2.0, 6)

        props = dict(rec)
        props["_cx"] = cx
        props["_cy"] = cy

        features.append({
            "type": "Feature",
            "id": int(rec["Unique_ID"]),
            "properties": props,
            "geometry": geom,
        })

    fc = {
        "type": "FeatureCollection",
        "bbox": bbox,
        "features": features,
    }

    geojson_str = json.dumps(fc, separators=(",", ":"), ensure_ascii=False)
    with open(GEOJSON_PATH, "w", encoding="utf-8") as f:
        f.write(geojson_str)

    with open(JS_PATH, "w", encoding="utf-8") as f:
        f.write("window.ROADS_GEOJSON = ")
        f.write(geojson_str)
        f.write(";\n")

    print(f"Converted {len(features)} features (MultiPolygons: {multipoly_count}, Polygons with holes: {hole_count})")
    print(f"BBox (WGS84): {bbox}")
    print(f"GeoJSON size: {os.path.getsize(GEOJSON_PATH) / (1024*1024):.2f} MB -> {GEOJSON_PATH}")
    print(f"JS bundle size: {os.path.getsize(JS_PATH) / (1024*1024):.2f} MB -> {JS_PATH}")


if __name__ == "__main__":
    main()

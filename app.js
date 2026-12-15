/**
 * Quetta Road Survey GIS — Interactive WebGL Parcel Explorer
 * Powered by MapLibre GL JS + converted WGS84 GeoJSON (from UTM Zone 42N Shapefile)
 */

(() => {
  "use strict";

  const STORAGE_KEY = "quetta_road_survey_edits_v1";
  const SURVEY_FIELDS = [
    "shop_name",
    "Buld_Type",
    "Buld_Usage",
    "Devept_Sat",
    "Approval_s",
    "Parking",
    "Rod_Dist",
  ];

  // Distinct high-contrast cartographic palettes
  const ROAD_COLORS = {
    "Sabzal Road": "#38bdf8",
    "Spini Road": "#f97316",
    "Sariab Road": "#a855f7",
    "Airport Road": "#22c55e",
    "Samungli Road": "#eab308",
    "Link Badini Road": "#ec4899",
    "Zarghoon Road": "#14b8a6",
    "Link Shahwani Road": "#ef4444",
  };

  const DISTRICT_COLORS = {
    "Quetta East": "#38bdf8",
    "Quetta West": "#f97316",
  };

  const TEHSIL_COLORS = {
    Brewery: "#38bdf8",
    Saddar: "#22c55e",
    Sariab: "#a855f7",
    City: "#f59e0b",
  };

  const AREA_STOPS = [
    [0, "#3b82f6", "< 100 m²"],
    [150, "#06b6d4", "150 m²"],
    [400, "#22c55e", "400 m²"],
    [1200, "#eab308", "1,200 m²"],
    [4000, "#ef4444", "≥ 4,000 m²"],
  ];

  const BASEMAP_LAYERS = {
    "satellite-hybrid": ["bm-satellite", "bm-labels"],
    dark: ["bm-dark"],
    light: ["bm-light"],
    osm: ["bm-osm"],
  };

  // Application State
  const state = {
    geojson: null,
    featureById: new Map(),
    roadStats: [],
    districts: [],
    tehsils: [],
    activeBasemap: "satellite-hybrid",
    colorBy: "Road_Name",
    fillOpacity: 0.58,
    filters: {
      district: "all",
      tehsil: "all",
      area: "all",
      survey: "all",
      roads: new Set(),
    },
    hoveredId: null,
    selectedId: null,
    surveyEdits: {},
    measureMode: false,
    measurePoints: [],
  };

  let map = null;
  let toastTimer = null;

  // DOM References
  const dom = {
    loadingOverlay: document.getElementById("loading-overlay"),
    loadingStatus: document.getElementById("loading-status"),
    sidebar: document.getElementById("sidebar"),
    sidebarCloseBtn: document.getElementById("sidebar-close-btn"),
    sidebarOpenBtn: document.getElementById("sidebar-open-btn"),
    searchInput: document.getElementById("search-input"),
    searchClear: document.getElementById("search-clear"),
    searchResults: document.getElementById("search-results"),
    kpiCount: document.getElementById("kpi-count"),
    kpiCountSub: document.getElementById("kpi-count-sub"),
    kpiArea: document.getElementById("kpi-area"),
    kpiAreaSub: document.getElementById("kpi-area-sub"),
    kpiAvgArea: document.getElementById("kpi-avg-area"),
    kpiAvgMarla: document.getElementById("kpi-avg-marla"),
    kpiSurveyed: document.getElementById("kpi-surveyed"),
    kpiSurveyBar: document.getElementById("kpi-survey-bar"),
    colorBySelect: document.getElementById("color-by-select"),
    opacitySlider: document.getElementById("opacity-slider"),
    opacityLabel: document.getElementById("opacity-label"),
    districtPills: document.getElementById("district-pills"),
    tehsilPills: document.getElementById("tehsil-pills"),
    areaPills: document.getElementById("area-pills"),
    surveyPills: document.getElementById("survey-pills"),
    roadList: document.getElementById("road-list"),
    resetFiltersBtn: document.getElementById("reset-filters-btn"),
    selectAllRoadsBtn: document.getElementById("select-all-roads-btn"),
    btnExportGeojson: document.getElementById("btn-export-geojson"),
    btnExportCsv: document.getElementById("btn-export-csv"),
    btnFitFiltered: document.getElementById("btn-fit-filtered"),
    btnResetView: document.getElementById("btn-reset-view"),
    btnMeasure: document.getElementById("btn-measure"),
    measureBanner: document.getElementById("measure-banner"),
    measureValue: document.getElementById("measure-value"),
    measurePts: document.getElementById("measure-pts"),
    measureUndo: document.getElementById("measure-undo"),
    measureClear: document.getElementById("measure-clear"),
    measureDone: document.getElementById("measure-done"),
    legendTitle: document.getElementById("legend-title"),
    legendItems: document.getElementById("legend-items"),
    legendToggle: document.getElementById("legend-toggle"),
    coordWgs: document.getElementById("coord-wgs"),
    coordUtm: document.getElementById("coord-utm"),
    coordZoom: document.getElementById("coord-zoom"),
    hoverTooltip: document.getElementById("hover-tooltip"),
    inspector: document.getElementById("inspector"),
    inspectorClose: document.getElementById("inspector-close"),
    inspRoadBadge: document.getElementById("insp-road-badge"),
    inspSurveyBadge: document.getElementById("insp-survey-badge"),
    inspTitle: document.getElementById("insp-title"),
    inspSub: document.getElementById("insp-sub"),
    inspZoomBtn: document.getElementById("insp-zoom-btn"),
    inspGmapsLink: document.getElementById("insp-gmaps-link"),
    inspCopyCoords: document.getElementById("insp-copy-coords"),
    inspGisGrid: document.getElementById("insp-gis-grid"),
    surveyForm: document.getElementById("survey-form"),
    btnClearSurvey: document.getElementById("btn-clear-survey"),
    fShopName: document.getElementById("f-shop-name"),
    fBuldType: document.getElementById("f-buld-type"),
    fBuldUsage: document.getElementById("f-buld-usage"),
    fDeveptSat: document.getElementById("f-devept-sat"),
    fApprovalS: document.getElementById("f-approval-s"),
    fParking: document.getElementById("f-parking"),
    fRodDist: document.getElementById("f-rod-dist"),
    toast: document.getElementById("toast"),
  };

  // =========================================================
  // Utility Functions
  // =========================================================

  function fmtInt(n) {
    return Number(n).toLocaleString("en-US");
  }

  function fmtNum(n, dec = 1) {
    return Number(n).toLocaleString("en-US", {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    });
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add("hidden"), 2600);
  }

  // Forward WGS84 (lat, lon) -> UTM Zone 42N (Easting, Northing)
  function latLonToUtm42N(latDeg, lonDeg) {
    const a = 6378137.0;
    const f = 1 / 298.257223563;
    const e2 = f * (2 - f);
    const ep2 = e2 / (1 - e2);
    const k0 = 0.9996;
    const lon0 = (69.0 * Math.PI) / 180;

    const phi = (latDeg * Math.PI) / 180;
    const lam = (lonDeg * Math.PI) / 180;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const tanP = Math.tan(phi);

    const N = a / Math.sqrt(1 - e2 * sinP * sinP);
    const T = tanP * tanP;
    const C = ep2 * cosP * cosP;
    const A = cosP * (lam - lon0);

    const M =
      a *
      ((1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256) * phi -
        ((3 * e2) / 8 + (3 * e2 * e2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi) +
        ((15 * e2 * e2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi) -
        ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));

    const easting =
      500000 +
      k0 *
        N *
        (A +
          ((1 - T + C) * A ** 3) / 6 +
          ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120);

    const northing =
      k0 *
      (M +
        N *
          tanP *
          ((A * A) / 2 +
            ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 +
            ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720));

    return { easting: Math.round(easting), northing: Math.round(northing) };
  }

  function haversineMeters(a, b) {
    const R = 6371008.8;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(b[1] - a[1]);
    const dLon = toRad(b[0] - a[0]);
    const lat1 = toRad(a[1]);
    const lat2 = toRad(b[1]);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function computeFeatureBbox(geom) {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    const scanRing = (ring) => {
      for (let i = 0; i < ring.length; i++) {
        const [x, y] = ring[i];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    };
    if (geom.type === "Polygon") {
      geom.coordinates.forEach(scanRing);
    } else if (geom.type === "MultiPolygon") {
      geom.coordinates.forEach((poly) => poly.forEach(scanRing));
    }
    return [
      [minX, minY],
      [maxX, maxY],
    ];
  }

  function isFeatureSurveyed(props) {
    return SURVEY_FIELDS.some((f) => String(props[f] ?? "").trim() !== "");
  }

  function loadSurveyEdits() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function persistSurveyEdits() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.surveyEdits));
    } catch {
      // Ignore storage quota errors
    }
  }

  // =========================================================
  // Data Loading & Indexing
  // =========================================================

  async function loadGeoJSON() {
    if (window.ROADS_GEOJSON && Array.isArray(window.ROADS_GEOJSON.features)) {
      return window.ROADS_GEOJSON;
    }
    dom.loadingStatus.textContent = "Fetching roads_gis_data.geojson…";
    const resp = await fetch("data/roads_gis_data.geojson");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading GeoJSON`);
    return await resp.json();
  }

  function prepareDataset(fc) {
    state.surveyEdits = loadSurveyEdits();
    state.geojson = fc;

    const roadMap = new Map();
    const districtSet = new Set();
    const tehsilSet = new Set();

    for (const feat of fc.features) {
      const id = feat.id ?? feat.properties.Unique_ID;
      feat.id = id;
      const p = feat.properties;

      // Apply any locally saved survey edits
      const edit = state.surveyEdits[String(id)];
      if (edit) {
        for (const key of SURVEY_FIELDS) {
          if (edit[key] !== undefined) p[key] = edit[key];
        }
      }
      p._surveyed = isFeatureSurveyed(p) ? 1 : 0;

      state.featureById.set(id, feat);

      districtSet.add(p.District);
      tehsilSet.add(p.Tehsil);

      const r = p.Road_Name;
      if (!roadMap.has(r)) {
        roadMap.set(r, {
          name: r,
          totalCount: 0,
          bbox: [Infinity, Infinity, -Infinity, -Infinity],
        });
      }
      const rs = roadMap.get(r);
      rs.totalCount++;
      if (p._cx < rs.bbox[0]) rs.bbox[0] = p._cx;
      if (p._cy < rs.bbox[1]) rs.bbox[1] = p._cy;
      if (p._cx > rs.bbox[2]) rs.bbox[2] = p._cx;
      if (p._cy > rs.bbox[3]) rs.bbox[3] = p._cy;
    }

    state.districts = Array.from(districtSet).sort();
    state.tehsils = Array.from(tehsilSet).sort();
    state.roadStats = Array.from(roadMap.values()).sort((a, b) => b.totalCount - a.totalCount);
    state.filters.roads = new Set(state.roadStats.map((r) => r.name));
  }

  // =========================================================
  // MapLibre GL Initialization & Symbology
  // =========================================================

  function buildFillColorExpression(mode) {
    if (mode === "Road_Name") {
      const expr = ["match", ["get", "Road_Name"]];
      for (const [k, v] of Object.entries(ROAD_COLORS)) expr.push(k, v);
      expr.push("#94a3b8");
      return expr;
    }
    if (mode === "District") {
      const expr = ["match", ["get", "District"]];
      for (const [k, v] of Object.entries(DISTRICT_COLORS)) expr.push(k, v);
      expr.push("#94a3b8");
      return expr;
    }
    if (mode === "Tehsil") {
      const expr = ["match", ["get", "Tehsil"]];
      for (const [k, v] of Object.entries(TEHSIL_COLORS)) expr.push(k, v);
      expr.push("#94a3b8");
      return expr;
    }
    if (mode === "Shp_Area") {
      return [
        "interpolate",
        ["linear"],
        ["get", "Shp_Area"],
        0, "#3b82f6",
        150, "#06b6d4",
        400, "#22c55e",
        1200, "#eab308",
        4000, "#ef4444",
      ];
    }
    if (mode === "Survey_Status") {
      return ["case", ["==", ["get", "_surveyed"], 1], "#22c55e", "#64748b"];
    }
    return "#38bdf8";
  }

  function createMapStyle() {
    return {
      version: 8,
      sources: {
        "src-satellite": {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: "Tiles &copy; Esri &mdash; Maxar, Earthstar Geographics",
        },
        "src-labels": {
          type: "raster",
          tiles: [
            "https://a.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}@2x.png",
            "https://b.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}@2x.png",
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: "&copy; CARTO &copy; OpenStreetMap",
        },
        "src-dark": {
          type: "raster",
          tiles: [
            "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
            "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: "&copy; CARTO &copy; OpenStreetMap",
        },
        "src-light": {
          type: "raster",
          tiles: [
            "https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png",
            "https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png",
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: "&copy; CARTO &copy; OpenStreetMap",
        },
        "src-osm": {
          type: "raster",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
          maxzoom: 19,
          attribution: "&copy; OpenStreetMap contributors",
        },
      },
      layers: [
        {
          id: "background",
          type: "background",
          paint: { "background-color": "#0b1120" },
        },
        {
          id: "bm-satellite",
          type: "raster",
          source: "src-satellite",
          layout: { visibility: "visible" },
        },
        {
          id: "bm-dark",
          type: "raster",
          source: "src-dark",
          layout: { visibility: "none" },
        },
        {
          id: "bm-light",
          type: "raster",
          source: "src-light",
          layout: { visibility: "none" },
        },
        {
          id: "bm-osm",
          type: "raster",
          source: "src-osm",
          layout: { visibility: "none" },
        },
        {
          id: "bm-labels",
          type: "raster",
          source: "src-labels",
          layout: { visibility: "visible" },
          paint: { "raster-opacity": 0.85 },
        },
      ],
    };
  }

  function initMap() {
    const bbox = state.geojson.bbox || [66.945, 30.084, 67.006, 30.265];
    map = new maplibregl.Map({
      container: "map",
      style: createMapStyle(),
      center: [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2],
      zoom: 12.2,
      minZoom: 9,
      maxZoom: 20,
      pitchWithRotate: true,
      attributionControl: true,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-right");

    map.on("load", () => {
      // Parcel GeoJSON source
      map.addSource("parcels", {
        type: "geojson",
        data: state.geojson,
      });

      // Parcel Fill Layer (placed below labels so road names remain readable on satellite)
      map.addLayer(
        {
          id: "parcels-fill",
          type: "fill",
          source: "parcels",
          paint: {
            "fill-color": buildFillColorExpression(state.colorBy),
            "fill-opacity": [
              "case",
              ["boolean", ["feature-state", "selected"], false],
              0.82,
              ["boolean", ["feature-state", "hover"], false],
              Math.min(0.9, state.fillOpacity + 0.25),
              state.fillOpacity,
            ],
          },
        },
        "bm-labels"
      );

      // Parcel Crisp Outline Layer
      map.addLayer(
        {
          id: "parcels-outline",
          type: "line",
          source: "parcels",
          paint: {
            "line-color": [
              "case",
              ["boolean", ["feature-state", "selected"], false],
              "#fde047",
              ["boolean", ["feature-state", "hover"], false],
              "#ffffff",
              "rgba(15, 23, 42, 0.72)",
            ],
            "line-width": [
              "case",
              ["boolean", ["feature-state", "selected"], false],
              3.2,
              ["boolean", ["feature-state", "hover"], false],
              2.2,
              ["interpolate", ["linear"], ["zoom"], 11, 0.4, 15, 1.0, 18, 1.6],
            ],
          },
        },
        "bm-labels"
      );

      // Selected Parcel Top Glow Layer (above labels)
      map.addLayer({
        id: "parcels-selected-glow",
        type: "line",
        source: "parcels",
        filter: ["==", ["get", "Unique_ID"], -1],
        paint: {
          "line-color": "#facc15",
          "line-width": 3.5,
          "line-opacity": 0.95,
        },
      });

      // Measurement Tool Source & Layers
      map.addSource("measure-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "measure-line",
        type: "line",
        source: "measure-src",
        filter: ["==", ["geometry-type"], "LineString"],
        paint: {
          "line-color": "#fbbf24",
          "line-width": 3,
          "line-dasharray": [2, 1.5],
        },
      });

      map.addLayer({
        id: "measure-points",
        type: "circle",
        source: "measure-src",
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-radius": 5,
          "circle-color": "#f59e0b",
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
        },
      });

      // Fit to full extent cleanly with sidebar padding
      fitToBbox(bbox, false);

      setupMapEvents();
      applyFiltersAndRefresh();
      renderLegend();

      // Dismiss loading screen
      dom.loadingOverlay.classList.add("fade-out");
      setTimeout(() => dom.loadingOverlay.classList.add("hidden"), 380);
    });
  }

  function fitToBbox(bbox, animate = true) {
    if (!map || !bbox) return;
    const isMobile = window.innerWidth <= 820;
    const leftPad = !isMobile && !dom.sidebar.classList.contains("collapsed") ? 390 : 40;
    const rightPad = !isMobile && !dom.inspector.classList.contains("hidden") ? 400 : 40;
    map.fitBounds(
      [
        [bbox[0], bbox[1]],
        [bbox[2], bbox[3]],
      ],
      {
        padding: { top: 64, bottom: 64, left: leftPad, right: rightPad },
        duration: animate ? 850 : 0,
        maxZoom: 18,
      }
    );
  }

  // =========================================================
  // Map Interaction Handlers (Hover, Click, Measure, Coords)
  // =========================================================

  function setupMapEvents() {
    // Live coordinates bar
    map.on("mousemove", (e) => {
      const { lng, lat } = e.lngLat;
      const utm = latLonToUtm42N(lat, lng);
      dom.coordWgs.textContent = `WGS84: ${lat.toFixed(6)}°N, ${lng.toFixed(6)}°E`;
      dom.coordUtm.textContent = `UTM 42N: ${utm.easting}E, ${utm.northing}N`;
    });

    map.on("zoom", () => {
      dom.coordZoom.textContent = `Zoom: ${map.getZoom().toFixed(1)}`;
    });

    // Parcel hover
    map.on("mousemove", "parcels-fill", (e) => {
      if (state.measureMode) {
        map.getCanvas().style.cursor = "crosshair";
        dom.hoverTooltip.classList.add("hidden");
        return;
      }

      map.getCanvas().style.cursor = "pointer";
      const feat = e.features && e.features[0];
      if (!feat) return;

      const fid = feat.id;
      if (state.hoveredId !== null && state.hoveredId !== fid) {
        map.setFeatureState({ source: "parcels", id: state.hoveredId }, { hover: false });
      }
      state.hoveredId = fid;
      map.setFeatureState({ source: "parcels", id: fid }, { hover: true });

      const p = feat.properties;
      const color = ROAD_COLORS[p.Road_Name] || "#38bdf8";
      const marla = (Number(p.Shp_Area) / 25.2929).toFixed(1);
      const shopHtml = p.shop_name
        ? `<div class="tt-shop">${escapeHtml(p.shop_name)}</div>`
        : "";

      dom.hoverTooltip.innerHTML = `
        <div class="tt-road"><span class="tt-dot" style="background:${color}"></span>${escapeHtml(p.Road_Name)}</div>
        <div class="tt-title">Parcel #${escapeHtml(p.parcel_id)}</div>
        <div class="tt-meta">
          <span>${fmtNum(p.Shp_Area, 1)} m² (${marla} M)</span>
          <span>${escapeHtml(p.Tehsil)}</span>
        </div>
        ${shopHtml}
      `;

      const x = Math.min(window.innerWidth - 250, e.originalEvent.clientX + 14);
      const y = Math.min(window.innerHeight - 110, e.originalEvent.clientY + 14);
      dom.hoverTooltip.style.left = `${x}px`;
      dom.hoverTooltip.style.top = `${y}px`;
      dom.hoverTooltip.classList.remove("hidden");
    });

    map.on("mouseleave", "parcels-fill", () => {
      if (!state.measureMode) map.getCanvas().style.cursor = "";
      if (state.hoveredId !== null) {
        map.setFeatureState({ source: "parcels", id: state.hoveredId }, { hover: false });
        state.hoveredId = null;
      }
      dom.hoverTooltip.classList.add("hidden");
    });

    // Parcel click (or measure click)
    map.on("click", (e) => {
      if (state.measureMode) {
        addMeasurePoint([e.lngLat.lng, e.lngLat.lat]);
        return;
      }

      const feats = map.queryRenderedFeatures(e.point, { layers: ["parcels-fill"] });
      if (feats.length > 0) {
        selectParcel(feats[0].id, false);
      }
    });
  }

  // =========================================================
  // Filtering & KPI Analytics
  // =========================================================

  function matchesFilters(p) {
    if (state.filters.district !== "all" && p.District !== state.filters.district) return false;
    if (state.filters.tehsil !== "all" && p.Tehsil !== state.filters.tehsil) return false;
    if (!state.filters.roads.has(p.Road_Name)) return false;

    const a = Number(p.Shp_Area);
    if (state.filters.area === "xs" && a >= 150) return false;
    if (state.filters.area === "sm" && (a < 150 || a >= 500)) return false;
    if (state.filters.area === "md" && (a < 500 || a >= 2000)) return false;
    if (state.filters.area === "lg" && a < 2000) return false;

    if (state.filters.survey === "surveyed" && p._surveyed !== 1) return false;
    if (state.filters.survey === "unsurveyed" && p._surveyed !== 0) return false;

    return true;
  }

  function buildMapLibreFilter() {
    const clauses = ["all"];

    if (state.filters.district !== "all") {
      clauses.push(["==", ["get", "District"], state.filters.district]);
    }
    if (state.filters.tehsil !== "all") {
      clauses.push(["==", ["get", "Tehsil"], state.filters.tehsil]);
    }

    const activeRoads = Array.from(state.filters.roads);
    if (activeRoads.length === 0) {
      clauses.push(["==", ["get", "Unique_ID"], -999]);
    } else if (activeRoads.length < state.roadStats.length) {
      clauses.push(["in", ["get", "Road_Name"], ["literal", activeRoads]]);
    }

    if (state.filters.area === "xs") clauses.push(["<", ["get", "Shp_Area"], 150]);
    else if (state.filters.area === "sm") {
      clauses.push([">=", ["get", "Shp_Area"], 150]);
      clauses.push(["<", ["get", "Shp_Area"], 500]);
    } else if (state.filters.area === "md") {
      clauses.push([">=", ["get", "Shp_Area"], 500]);
      clauses.push(["<", ["get", "Shp_Area"], 2000]);
    } else if (state.filters.area === "lg") {
      clauses.push([">=", ["get", "Shp_Area"], 2000]);
    }

    if (state.filters.survey === "surveyed") {
      clauses.push(["==", ["get", "_surveyed"], 1]);
    } else if (state.filters.survey === "unsurveyed") {
      clauses.push(["==", ["get", "_surveyed"], 0]);
    }

    return clauses.length === 1 ? null : clauses;
  }

  function getFilteredFeatures() {
    return state.geojson.features.filter((f) => matchesFilters(f.properties));
  }

  function applyFiltersAndRefresh() {
    if (map && map.getLayer("parcels-fill")) {
      const fExpr = buildMapLibreFilter();
      map.setFilter("parcels-fill", fExpr);
      map.setFilter("parcels-outline", fExpr);
    }

    // Recompute KPIs and per-road counts (ignoring road filter for road-bar display if desired,
    // or reflecting all active non-road filters so user sees available counts per road)
    let visibleCount = 0;
    let totalAreaM2 = 0;
    let surveyedCount = 0;
    const roadVisibleCounts = new Map();
    for (const rs of state.roadStats) roadVisibleCounts.set(rs.name, 0);

    for (const feat of state.geojson.features) {
      const p = feat.properties;
      // Check non-road filters for road row count display
      const nonRoadPass =
        (state.filters.district === "all" || p.District === state.filters.district) &&
        (state.filters.tehsil === "all" || p.Tehsil === state.filters.tehsil) &&
        (state.filters.area === "all" ||
          (state.filters.area === "xs" && p.Shp_Area < 150) ||
          (state.filters.area === "sm" && p.Shp_Area >= 150 && p.Shp_Area < 500) ||
          (state.filters.area === "md" && p.Shp_Area >= 500 && p.Shp_Area < 2000) ||
          (state.filters.area === "lg" && p.Shp_Area >= 2000)) &&
        (state.filters.survey === "all" ||
          (state.filters.survey === "surveyed" && p._surveyed === 1) ||
          (state.filters.survey === "unsurveyed" && p._surveyed === 0));

      if (nonRoadPass) {
        roadVisibleCounts.set(p.Road_Name, (roadVisibleCounts.get(p.Road_Name) || 0) + 1);
        if (state.filters.roads.has(p.Road_Name)) {
          visibleCount++;
          totalAreaM2 += Number(p.Shp_Area);
          if (p._surveyed === 1) surveyedCount++;
        }
      }
    }

    const totalAll = state.geojson.features.length;
    dom.kpiCount.textContent = fmtInt(visibleCount);
    dom.kpiCountSub.textContent = `of ${fmtInt(totalAll)} total`;

    if (totalAreaM2 >= 1_000_000) {
      dom.kpiArea.textContent = fmtNum(totalAreaM2 / 1_000_000, 2);
      dom.kpiAreaSub.textContent = `km² (${fmtNum(totalAreaM2 / 10000, 1)} ha)`;
    } else {
      dom.kpiArea.textContent = fmtNum(totalAreaM2 / 10000, 2);
      dom.kpiAreaSub.textContent = `hectares (${fmtInt(Math.round(totalAreaM2))} m²)`;
    }

    const avgArea = visibleCount > 0 ? totalAreaM2 / visibleCount : 0;
    dom.kpiAvgArea.textContent = fmtNum(avgArea, 0);
    dom.kpiAvgMarla.textContent = `m² (~${fmtNum(avgArea / 25.2929, 1)} Marla)`;

    const pct = visibleCount > 0 ? (surveyedCount / visibleCount) * 100 : 0;
    dom.kpiSurveyed.textContent = `${fmtInt(surveyedCount)} (${pct.toFixed(1)}%)`;
    dom.kpiSurveyBar.style.width = `${Math.min(100, pct)}%`;

    renderRoadList(roadVisibleCounts);
  }

  // =========================================================
  // UI Rendering (Pills, Road List, Legend)
  // =========================================================

  function renderAdminPills() {
    // District pills
    dom.districtPills.innerHTML = "";
    ["all", ...state.districts].forEach((d) => {
      const btn = document.createElement("button");
      btn.className = "pill" + (state.filters.district === d ? " active" : "");
      btn.textContent = d === "all" ? "All" : d;
      btn.addEventListener("click", () => {
        state.filters.district = d;
        dom.districtPills.querySelectorAll(".pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        applyFiltersAndRefresh();
      });
      dom.districtPills.appendChild(btn);
    });

    // Tehsil pills
    dom.tehsilPills.innerHTML = "";
    ["all", ...state.tehsils].forEach((t) => {
      const btn = document.createElement("button");
      btn.className = "pill" + (state.filters.tehsil === t ? " active" : "");
      btn.textContent = t === "all" ? "All" : t;
      btn.addEventListener("click", () => {
        state.filters.tehsil = t;
        dom.tehsilPills.querySelectorAll(".pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        applyFiltersAndRefresh();
      });
      dom.tehsilPills.appendChild(btn);
    });
  }

  function renderRoadList(countsMap) {
    const maxCount = Math.max(1, ...Array.from(countsMap.values()));
    dom.roadList.innerHTML = "";

    for (const rs of state.roadStats) {
      const count = countsMap.get(rs.name) || 0;
      const active = state.filters.roads.has(rs.name);
      const color = ROAD_COLORS[rs.name] || "#94a3b8";
      const pct = (count / maxCount) * 100;

      const row = document.createElement("div");
      row.className = "road-row" + (active ? "" : " inactive");
      row.innerHTML = `
        <span class="road-swatch" style="background:${color}"></span>
        <div class="road-info">
          <div class="road-top">
            <span class="road-name" title="${escapeHtml(rs.name)}">${escapeHtml(rs.name)}</span>
            <span class="road-count">${fmtInt(count)}</span>
          </div>
          <div class="road-bar-track">
            <div class="road-bar-fill" style="width:${pct.toFixed(1)}%; background:${color}"></div>
          </div>
        </div>
        <button class="road-zoom-btn" title="Zoom to ${escapeHtml(rs.name)}" aria-label="Zoom to ${escapeHtml(rs.name)}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><line x1="12" y1="3" x2="12" y2="7"/><line x1="12" y1="17" x2="12" y2="21"/><line x1="3" y1="12" x2="7" y2="12"/><line x1="17" y1="12" x2="21" y2="12"/></svg>
        </button>
      `;

      row.addEventListener("click", (e) => {
        if (e.target.closest(".road-zoom-btn")) return;
        if (state.filters.roads.has(rs.name)) {
          // If all roads are currently active, solo this road on click for intuitive exploration
          if (state.filters.roads.size === state.roadStats.length) {
            state.filters.roads = new Set([rs.name]);
          } else {
            state.filters.roads.delete(rs.name);
            if (state.filters.roads.size === 0) {
              state.filters.roads = new Set(state.roadStats.map((r) => r.name));
            }
          }
        } else {
          state.filters.roads.add(rs.name);
        }
        applyFiltersAndRefresh();
      });

      row.querySelector(".road-zoom-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        if (!state.filters.roads.has(rs.name)) {
          state.filters.roads.add(rs.name);
          applyFiltersAndRefresh();
        }
        fitToBbox(rs.bbox, true);
      });

      dom.roadList.appendChild(row);
    }

    const allSelected = state.filters.roads.size === state.roadStats.length;
    dom.selectAllRoadsBtn.textContent = allSelected ? "All Active" : "Show All";
  }

  function renderLegend() {
    const mode = state.colorBy;
    let title = "Legend";
    let items = [];

    if (mode === "Road_Name") {
      title = "Road Corridors";
      items = state.roadStats.map((r) => [ROAD_COLORS[r.name] || "#94a3b8", r.name]);
    } else if (mode === "District") {
      title = "Districts";
      items = Object.entries(DISTRICT_COLORS).map(([k, v]) => [v, k]);
    } else if (mode === "Tehsil") {
      title = "Tehsils";
      items = Object.entries(TEHSIL_COLORS).map(([k, v]) => [v, k]);
    } else if (mode === "Shp_Area") {
      title = "Parcel Area (m²)";
      items = AREA_STOPS.map(([, c, label]) => [c, label]);
    } else if (mode === "Survey_Status") {
      title = "Survey Status";
      items = [
        ["#22c55e", "Surveyed (Data Entered)"],
        ["#64748b", "Unsurveyed"],
      ];
    }

    dom.legendTitle.textContent = title;
    dom.legendItems.innerHTML = items
      .map(
        ([color, label]) => `
        <div class="legend-item">
          <span class="legend-swatch" style="background:${color}"></span>
          <span>${escapeHtml(label)}</span>
        </div>
      `
      )
      .join("");
  }

  // =========================================================
  // Parcel Inspector & Live Road Survey Editor
  // =========================================================

  function selectParcel(id, flyTo = false) {
    const feat = state.featureById.get(id);
    if (!feat) return;

    if (state.selectedId !== null && map) {
      map.setFeatureState({ source: "parcels", id: state.selectedId }, { selected: false });
    }
    state.selectedId = id;
    if (map) {
      map.setFeatureState({ source: "parcels", id }, { selected: true });
      map.setFilter("parcels-selected-glow", ["==", ["get", "Unique_ID"], feat.properties.Unique_ID]);
    }

    const p = feat.properties;
    const roadColor = ROAD_COLORS[p.Road_Name] || "#38bdf8";
    const utm = latLonToUtm42N(p._cy, p._cx);
    const marla = Number(p.Shp_Area) / 25.2929;
    const sqft = Number(p.Shp_Area) * 10.7639;

    dom.inspRoadBadge.textContent = p.Road_Name;
    dom.inspRoadBadge.style.background = roadColor;

    const surveyed = p._surveyed === 1;
    dom.inspSurveyBadge.textContent = surveyed ? "Surveyed" : "Unsurveyed";
    dom.inspSurveyBadge.classList.toggle("surveyed", surveyed);

    dom.inspTitle.textContent = p.shop_name
      ? `${p.shop_name} (#${p.parcel_id})`
      : `Parcel #${p.parcel_id}`;
    dom.inspSub.textContent = `Unique ID: ${p.Unique_ID} · OBJECTID: ${p.OBJECTID}`;

    dom.inspGmapsLink.href = `https://www.google.com/maps?q=${p._cy},${p._cx}&t=k`;

    dom.inspGisGrid.innerHTML = `
      <div class="attr-box">
        <div class="attr-label">District</div>
        <div class="attr-val">${escapeHtml(p.District)}</div>
      </div>
      <div class="attr-box">
        <div class="attr-label">Tehsil</div>
        <div class="attr-val">${escapeHtml(p.Tehsil)}</div>
      </div>
      <div class="attr-box">
        <div class="attr-label">Parcel Area</div>
        <div class="attr-val mono">${fmtNum(p.Shp_Area, 2)} m²</div>
      </div>
      <div class="attr-box">
        <div class="attr-label">Local Area</div>
        <div class="attr-val mono">${fmtNum(marla, 2)} Marla</div>
      </div>
      <div class="attr-box">
        <div class="attr-label">Perimeter</div>
        <div class="attr-val mono">${fmtNum(p.Shp_Len, 2)} m</div>
      </div>
      <div class="attr-box">
        <div class="attr-label">Area (Sq. Ft)</div>
        <div class="attr-val mono">${fmtInt(Math.round(sqft))} ft²</div>
      </div>
      <div class="attr-box full">
        <div class="attr-label">Centroid (WGS84 / UTM Zone 42N)</div>
        <div class="attr-val mono">${p._cy.toFixed(6)}°N, ${p._cx.toFixed(6)}°E · ${utm.easting}E, ${utm.northing}N</div>
      </div>
    `;

    // Populate survey form
    dom.fShopName.value = p.shop_name || "";
    setSelectOrValue(dom.fBuldType, p.Buld_Type || "");
    setSelectOrValue(dom.fBuldUsage, p.Buld_Usage || "");
    setSelectOrValue(dom.fDeveptSat, p.Devept_Sat || "");
    setSelectOrValue(dom.fApprovalS, p.Approval_s || "");
    setSelectOrValue(dom.fParking, p.Parking || "");
    dom.fRodDist.value = p.Rod_Dist || "";

    dom.inspector.classList.remove("hidden");
    document.body.classList.add("inspector-open");

    if (flyTo && map) {
      const [[x1, y1], [x2, y2]] = computeFeatureBbox(feat.geometry);
      fitToBbox([x1, y1, x2, y2], true);
    }
  }

  function setSelectOrValue(selectEl, val) {
    if (!val) {
      selectEl.value = "";
      return;
    }
    const exists = Array.from(selectEl.options).some((o) => o.value === val);
    if (!exists) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = val;
      selectEl.appendChild(opt);
    }
    selectEl.value = val;
  }

  function closeInspector() {
    if (state.selectedId !== null && map) {
      map.setFeatureState({ source: "parcels", id: state.selectedId }, { selected: false });
      map.setFilter("parcels-selected-glow", ["==", ["get", "Unique_ID"], -1]);
      state.selectedId = null;
    }
    dom.inspector.classList.add("hidden");
    document.body.classList.remove("inspector-open");
  }

  function saveCurrentSurvey(e) {
    e.preventDefault();
    if (state.selectedId === null) return;
    const feat = state.featureById.get(state.selectedId);
    if (!feat) return;

    const p = feat.properties;
    const entry = {
      shop_name: dom.fShopName.value.trim(),
      Buld_Type: dom.fBuldType.value.trim(),
      Buld_Usage: dom.fBuldUsage.value.trim(),
      Devept_Sat: dom.fDeveptSat.value.trim(),
      Approval_s: dom.fApprovalS.value.trim(),
      Parking: dom.fParking.value.trim(),
      Rod_Dist: dom.fRodDist.value.trim(),
    };

    Object.assign(p, entry);
    p._surveyed = isFeatureSurveyed(p) ? 1 : 0;

    if (p._surveyed === 1) {
      state.surveyEdits[String(state.selectedId)] = entry;
    } else {
      delete state.surveyEdits[String(state.selectedId)];
    }
    persistSurveyEdits();

    // Update GeoJSON source so Survey Status symbology & filters reflect live
    if (map && map.getSource("parcels")) {
      map.getSource("parcels").setData(state.geojson);
      map.setFeatureState({ source: "parcels", id: state.selectedId }, { selected: true });
    }

    selectParcel(state.selectedId, false);
    applyFiltersAndRefresh();
    showToast(`Saved survey data for Parcel #${p.parcel_id}`);
  }

  // =========================================================
  // Search Engine
  // =========================================================

  function handleSearch(query) {
    const q = query.trim().toLowerCase();
    dom.searchClear.classList.toggle("hidden", q.length === 0);

    if (q.length < 1) {
      dom.searchResults.classList.add("hidden");
      dom.searchResults.innerHTML = "";
      return;
    }

    const matches = [];
    for (const feat of state.geojson.features) {
      const p = feat.properties;
      const pid = String(p.parcel_id);
      const uid = String(p.Unique_ID);
      const oid = String(p.OBJECTID);
      const road = p.Road_Name.toLowerCase();
      const shop = (p.shop_name || "").toLowerCase();

      if (
        pid.includes(q) ||
        uid === q ||
        oid.includes(q) ||
        road.includes(q) ||
        (shop && shop.includes(q))
      ) {
        // Prioritize exact ID matches
        const score = pid === q || uid === q ? 0 : pid.startsWith(q) ? 1 : 2;
        matches.push({ feat, score });
        if (matches.length >= 60) break;
      }
    }

    matches.sort((a, b) => a.score - b.score);
    const top = matches.slice(0, 8);

    if (top.length === 0) {
      dom.searchResults.innerHTML = `<div class="search-item"><div class="search-item-meta">No parcels matching "${escapeHtml(query)}"</div></div>`;
      dom.searchResults.classList.remove("hidden");
      return;
    }

    dom.searchResults.innerHTML = top
      .map(({ feat }) => {
        const p = feat.properties;
        const label = p.shop_name ? `${p.shop_name} · Parcel #${p.parcel_id}` : `Parcel #${p.parcel_id}`;
        return `
          <div class="search-item" data-id="${feat.id}">
            <div class="search-item-main">
              <div class="search-item-title">${escapeHtml(label)}</div>
              <div class="search-item-meta">${escapeHtml(p.Road_Name)} · ${escapeHtml(p.Tehsil)} · ID ${p.Unique_ID}</div>
            </div>
            <div class="search-item-area">${fmtNum(p.Shp_Area, 0)} m²</div>
          </div>
        `;
      })
      .join("");

    dom.searchResults.querySelectorAll(".search-item[data-id]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = Number(el.dataset.id);
        const feat = state.featureById.get(id);
        if (feat && !state.filters.roads.has(feat.properties.Road_Name)) {
          state.filters.roads.add(feat.properties.Road_Name);
          applyFiltersAndRefresh();
        }
        selectParcel(id, true);
        dom.searchResults.classList.add("hidden");
      });
    });

    dom.searchResults.classList.remove("hidden");
  }

  // =========================================================
  // Distance Measurement Tool
  // =========================================================

  function toggleMeasureMode(forceOff = false) {
    state.measureMode = forceOff ? false : !state.measureMode;
    dom.btnMeasure.classList.toggle("active", state.measureMode);
    dom.measureBanner.classList.toggle("hidden", !state.measureMode);

    if (state.measureMode) {
      map.getCanvas().style.cursor = "crosshair";
      dom.hoverTooltip.classList.add("hidden");
      showToast("Click points on the map to measure distance");
    } else {
      map.getCanvas().style.cursor = "";
      clearMeasurement();
    }
  }

  function addMeasurePoint(lngLat) {
    state.measurePoints.push(lngLat);
    updateMeasureLayer();
  }

  function clearMeasurement() {
    state.measurePoints = [];
    updateMeasureLayer();
  }

  function updateMeasureLayer() {
    const pts = state.measurePoints;
    let totalM = 0;
    for (let i = 1; i < pts.length; i++) {
      totalM += haversineMeters(pts[i - 1], pts[i]);
    }

    dom.measurePts.textContent = String(pts.length);
    dom.measureValue.textContent =
      totalM >= 1000 ? `${(totalM / 1000).toFixed(3)} km` : `${totalM.toFixed(1)} m`;

    const features = pts.map((coord) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: coord },
      properties: {},
    }));
    if (pts.length >= 2) {
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: pts },
        properties: {},
      });
    }

    if (map && map.getSource("measure-src")) {
      map.getSource("measure-src").setData({ type: "FeatureCollection", features });
    }
  }

  // =========================================================
  // Export (GeoJSON & CSV)
  // =========================================================

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportFilteredGeoJSON() {
    const feats = getFilteredFeatures().map((f) => {
      const cleanProps = {};
      for (const [k, v] of Object.entries(f.properties)) {
        if (!k.startsWith("_")) cleanProps[k] = v;
      }
      return {
        type: "Feature",
        id: f.id,
        properties: cleanProps,
        geometry: f.geometry,
      };
    });

    const out = { type: "FeatureCollection", features: feats };
    downloadBlob(JSON.stringify(out), `quetta_roads_filtered_${feats.length}.geojson`, "application/geo+json");
    showToast(`Exported ${fmtInt(feats.length)} parcels to GeoJSON`);
  }

  function exportFilteredCSV() {
    const feats = getFilteredFeatures();
    const cols = [
      "Unique_ID",
      "OBJECTID",
      "parcel_id",
      "District",
      "Tehsil",
      "Road_Name",
      "Shp_Area",
      "Shp_Len",
      "shop_name",
      "Buld_Type",
      "Buld_Usage",
      "Devept_Sat",
      "Approval_s",
      "Parking",
      "Rod_Dist",
      "Centroid_Lat",
      "Centroid_Lon",
    ];
    const esc = (v) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const lines = [cols.join(",")];
    for (const f of feats) {
      const p = f.properties;
      lines.push(
        cols
          .map((c) => {
            if (c === "Centroid_Lat") return p._cy;
            if (c === "Centroid_Lon") return p._cx;
            return esc(p[c]);
          })
          .join(",")
      );
    }

    downloadBlob(lines.join("\n"), `quetta_roads_survey_${feats.length}.csv`, "text/csv;charset=utf-8");
    showToast(`Exported ${fmtInt(feats.length)} rows to CSV`);
  }

  // =========================================================
  // Basemap Switcher & Control Event Wiring
  // =========================================================

  function switchBasemap(key) {
    if (!map || !BASEMAP_LAYERS[key]) return;
    state.activeBasemap = key;
    const allBmLayers = ["bm-satellite", "bm-labels", "bm-dark", "bm-light", "bm-osm"];
    const activeSet = new Set(BASEMAP_LAYERS[key]);

    for (const layerId of allBmLayers) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, "visibility", activeSet.has(layerId) ? "visible" : "none");
      }
    }

    document.querySelectorAll(".bm-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.basemap === key);
    });
  }

  function bindUIEvents() {
    // Sidebar collapse/expand
    dom.sidebarCloseBtn.addEventListener("click", () => {
      dom.sidebar.classList.add("collapsed");
      dom.sidebarOpenBtn.classList.remove("hidden");
      document.body.classList.add("sidebar-collapsed");
    });

    dom.sidebarOpenBtn.addEventListener("click", () => {
      dom.sidebar.classList.remove("collapsed");
      dom.sidebarOpenBtn.classList.add("hidden");
      document.body.classList.remove("sidebar-collapsed");
    });

    // Search
    dom.searchInput.addEventListener("input", (e) => handleSearch(e.target.value));
    dom.searchClear.addEventListener("click", () => {
      dom.searchInput.value = "";
      handleSearch("");
      dom.searchInput.focus();
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".search-section")) {
        dom.searchResults.classList.add("hidden");
      }
    });

    // Symbology controls
    dom.colorBySelect.addEventListener("change", (e) => {
      state.colorBy = e.target.value;
      if (map && map.getLayer("parcels-fill")) {
        map.setPaintProperty("parcels-fill", "fill-color", buildFillColorExpression(state.colorBy));
      }
      renderLegend();
    });

    dom.opacitySlider.addEventListener("input", (e) => {
      const pct = Number(e.target.value);
      state.fillOpacity = pct / 100;
      dom.opacityLabel.textContent = `${pct}% fill`;
      if (map && map.getLayer("parcels-fill")) {
        map.setPaintProperty("parcels-fill", "fill-opacity", [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          0.82,
          ["boolean", ["feature-state", "hover"], false],
          Math.min(0.92, state.fillOpacity + 0.25),
          state.fillOpacity,
        ]);
      }
    });

    // Area & Survey pills
    dom.areaPills.querySelectorAll(".pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.area = btn.dataset.area;
        dom.areaPills.querySelectorAll(".pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        applyFiltersAndRefresh();
      });
    });

    dom.surveyPills.querySelectorAll(".pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.survey = btn.dataset.survey;
        dom.surveyPills.querySelectorAll(".pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        applyFiltersAndRefresh();
      });
    });

    // Reset all filters
    dom.resetFiltersBtn.addEventListener("click", () => {
      state.filters.district = "all";
      state.filters.tehsil = "all";
      state.filters.area = "all";
      state.filters.survey = "all";
      state.filters.roads = new Set(state.roadStats.map((r) => r.name));
      renderAdminPills();
      dom.areaPills.querySelectorAll(".pill").forEach((b) => b.classList.toggle("active", b.dataset.area === "all"));
      dom.surveyPills.querySelectorAll(".pill").forEach((b) => b.classList.toggle("active", b.dataset.survey === "all"));
      applyFiltersAndRefresh();
      showToast("All filters reset");
    });

    dom.selectAllRoadsBtn.addEventListener("click", () => {
      state.filters.roads = new Set(state.roadStats.map((r) => r.name));
      applyFiltersAndRefresh();
    });

    // Basemap buttons
    document.querySelectorAll(".bm-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchBasemap(btn.dataset.basemap));
    });

    // Fit & Reset View
    dom.btnResetView.addEventListener("click", () => fitToBbox(state.geojson.bbox, true));
    dom.btnFitFiltered.addEventListener("click", () => {
      const feats = getFilteredFeatures();
      if (feats.length === 0) {
        showToast("No parcels match current filters");
        return;
      }
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (const f of feats) {
        const { _cx, _cy } = f.properties;
        if (_cx < minX) minX = _cx;
        if (_cx > maxX) maxX = _cx;
        if (_cy < minY) minY = _cy;
        if (_cy > maxY) maxY = _cy;
      }
      const pad = 0.0006;
      fitToBbox([minX - pad, minY - pad, maxX + pad, maxY + pad], true);
    });

    // Measurement buttons
    dom.btnMeasure.addEventListener("click", () => toggleMeasureMode(false));
    dom.measureUndo.addEventListener("click", () => {
      state.measurePoints.pop();
      updateMeasureLayer();
    });
    dom.measureClear.addEventListener("click", clearMeasurement);
    dom.measureDone.addEventListener("click", () => toggleMeasureMode(true));

    // Legend collapse toggle
    dom.legendToggle.addEventListener("click", () => {
      dom.legendItems.classList.toggle("collapsed");
    });

    // Inspector actions
    dom.inspectorClose.addEventListener("click", closeInspector);
    dom.inspZoomBtn.addEventListener("click", () => {
      if (state.selectedId === null) return;
      const feat = state.featureById.get(state.selectedId);
      if (feat) {
        const [[x1, y1], [x2, y2]] = computeFeatureBbox(feat.geometry);
        fitToBbox([x1, y1, x2, y2], true);
      }
    });
    dom.inspCopyCoords.addEventListener("click", () => {
      if (state.selectedId === null) return;
      const feat = state.featureById.get(state.selectedId);
      if (!feat) return;
      const text = `${feat.properties._cy.toFixed(6)}, ${feat.properties._cx.toFixed(6)}`;
      navigator.clipboard?.writeText(text).then(
        () => showToast(`Copied: ${text}`),
        () => showToast(text)
      );
    });

    // Survey form save & clear
    dom.surveyForm.addEventListener("submit", saveCurrentSurvey);
    dom.btnClearSurvey.addEventListener("click", () => {
      dom.fShopName.value = "";
      dom.fBuldType.value = "";
      dom.fBuldUsage.value = "";
      dom.fDeveptSat.value = "";
      dom.fApprovalS.value = "";
      dom.fParking.value = "";
      dom.fRodDist.value = "";
      dom.surveyForm.requestSubmit();
    });

    // Export buttons
    dom.btnExportGeojson.addEventListener("click", exportFilteredGeoJSON);
    dom.btnExportCsv.addEventListener("click", exportFilteredCSV);

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (state.measureMode) toggleMeasureMode(true);
        else if (!dom.inspector.classList.contains("hidden")) closeInspector();
      }
    });
  }

  // =========================================================
  // Bootstrap
  // =========================================================

  async function boot() {
    try {
      const fc = await loadGeoJSON();
      prepareDataset(fc);
      renderAdminPills();
      bindUIEvents();
      initMap();
    } catch (err) {
      console.error("Failed to initialize GIS map:", err);
      dom.loadingStatus.textContent = `Error: ${err.message}`;
    }
  }

  boot();
})();

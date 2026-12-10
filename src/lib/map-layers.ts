import type maplibregl from 'maplibre-gl';

export type MapVisualMode = 'light' | 'streets' | 'satellite';

export const ESRI_LIGHT_BASE_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
];

export const ESRI_LIGHT_LABELS_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
];

export const ESRI_MAP_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
];

export const ESRI_SATELLITE_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
];

export const ESRI_LABELS_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
];

const LIGHT_BASE_LAYER_ID = 'propily-light-base-layer';
const LIGHT_LABELS_LAYER_ID = 'propily-light-labels-layer';
const STREETS_LAYER_ID = 'propily-map-layer';
const SAT_LAYER_ID = 'propily-satellite-layer';
const SAT_LABELS_LAYER_ID = 'propily-satellite-labels-layer';

/**
 * Safely checks whether WebGL is available in this browser/GPU environment.
 */
export function isWebglAvailable(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

/**
 * Inline MapLibre v8 multi-mode hybrid style:
 * - 'light': Spotter-style clean monochrome light canvas + reference labels (default)
 * - 'streets': Detailed London street & park topography
 * - 'satellite': High-resolution Esri aerial imagery + place labels
 */
export function buildHybridMapStyle(
  initialMode: MapVisualMode = 'light',
): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      'esri-light-base': {
        type: 'raster',
        tiles: ESRI_LIGHT_BASE_TILES,
        tileSize: 256,
        maxzoom: 16,
        attribution: '© Esri, HERE, Garmin, OpenStreetMap',
      },
      'esri-light-labels': {
        type: 'raster',
        tiles: ESRI_LIGHT_LABELS_TILES,
        tileSize: 256,
        maxzoom: 16,
      },
      'esri-map': {
        type: 'raster',
        tiles: ESRI_MAP_TILES,
        tileSize: 256,
        maxzoom: 19,
        attribution: '© Esri, HERE, Garmin, OpenStreetMap',
      },
      'esri-satellite': {
        type: 'raster',
        tiles: ESRI_SATELLITE_TILES,
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
      },
      'esri-labels': {
        type: 'raster',
        tiles: ESRI_LABELS_TILES,
        tileSize: 256,
        maxzoom: 19,
      },
    },
    layers: [
      {
        id: 'propily-bg',
        type: 'background',
        paint: { 'background-color': '#EFFAF4' },
      },
      {
        id: LIGHT_BASE_LAYER_ID,
        type: 'raster',
        source: 'esri-light-base',
        layout: { visibility: initialMode === 'light' ? 'visible' : 'none' },
      },
      {
        id: LIGHT_LABELS_LAYER_ID,
        type: 'raster',
        source: 'esri-light-labels',
        layout: { visibility: initialMode === 'light' ? 'visible' : 'none' },
      },
      {
        id: STREETS_LAYER_ID,
        type: 'raster',
        source: 'esri-map',
        layout: { visibility: initialMode === 'streets' ? 'visible' : 'none' },
      },
      {
        id: SAT_LAYER_ID,
        type: 'raster',
        source: 'esri-satellite',
        layout: { visibility: initialMode === 'satellite' ? 'visible' : 'none' },
        paint: {
          'raster-saturation': -0.15,
          'raster-contrast': 0.05,
        },
      },
      {
        id: SAT_LABELS_LAYER_ID,
        type: 'raster',
        source: 'esri-labels',
        layout: { visibility: initialMode === 'satellite' ? 'visible' : 'none' },
        paint: {
          'raster-opacity': 0.92,
        },
      },
    ],
  };
}

/**
 * Switches cleanly between Light (Spotter monochrome), Streets, and Hybrid Satellite
 * without recreating the map or losing markers and GeoJSON routes.
 */
export function applyHybridMapMode(
  map: maplibregl.Map,
  mode: MapVisualMode,
  routeLayerIds?: { casingId?: string; lineId?: string },
): void {
  const isLight = mode === 'light';
  const isStreets = mode === 'streets';
  const isSat = mode === 'satellite';

  if (map.getLayer(LIGHT_BASE_LAYER_ID)) {
    map.setLayoutProperty(LIGHT_BASE_LAYER_ID, 'visibility', isLight ? 'visible' : 'none');
  }
  if (map.getLayer(LIGHT_LABELS_LAYER_ID)) {
    map.setLayoutProperty(LIGHT_LABELS_LAYER_ID, 'visibility', isLight ? 'visible' : 'none');
  }
  if (map.getLayer(STREETS_LAYER_ID)) {
    map.setLayoutProperty(STREETS_LAYER_ID, 'visibility', isStreets ? 'visible' : 'none');
  }
  if (map.getLayer(SAT_LAYER_ID)) {
    map.setLayoutProperty(SAT_LAYER_ID, 'visibility', isSat ? 'visible' : 'none');
  }
  if (map.getLayer(SAT_LABELS_LAYER_ID)) {
    map.setLayoutProperty(SAT_LABELS_LAYER_ID, 'visibility', isSat ? 'visible' : 'none');
  }

  if (routeLayerIds?.casingId && map.getLayer(routeLayerIds.casingId)) {
    map.setPaintProperty(routeLayerIds.casingId, 'line-color', isSat ? '#0B2E27' : '#FFFFFF');
    map.setPaintProperty(routeLayerIds.casingId, 'line-opacity', isSat ? 0.85 : 0.92);
  }

  if (routeLayerIds?.lineId && map.getLayer(routeLayerIds.lineId)) {
    map.setPaintProperty(routeLayerIds.lineId, 'line-color', isSat ? '#16C784' : '#103F35');
    map.setPaintProperty(routeLayerIds.lineId, 'line-opacity', isSat ? 1.0 : 0.95);
  }

  map.getContainer().classList.toggle('propily-map-satellite', isSat);
}

/**
 * Adds a high-contrast GeoJSON route casing + dashed line at the top of the layer stack.
 */
export function addRouteLayers(
  map: maplibregl.Map,
  sourceId: string,
  casingLayerId: string,
  lineLayerId: string,
  initialMode: MapVisualMode = 'light',
): void {
  const isSat = initialMode === 'satellite';

  if (!map.getSource(sourceId)) {
    map.addSource(sourceId, {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [] },
      },
    });
  }

  if (!map.getLayer(casingLayerId)) {
    map.addLayer({
      id: casingLayerId,
      type: 'line',
      source: sourceId,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': isSat ? '#0B2E27' : '#FFFFFF',
        'line-width': 6,
        'line-opacity': isSat ? 0.85 : 0.92,
      },
    });
  }

  if (!map.getLayer(lineLayerId)) {
    map.addLayer({
      id: lineLayerId,
      type: 'line',
      source: sourceId,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': isSat ? '#16C784' : '#103F35',
        'line-width': 3.5,
        'line-dasharray': [2.2, 1.8],
        'line-opacity': isSat ? 1.0 : 0.95,
      },
    });
  }
}

/**
 * Collapses MapLibre's compact attribution pill to its (i) toggle so controls stay unobstructed.
 */
export function collapseAttributionControl(container: HTMLElement): void {
  container.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
}

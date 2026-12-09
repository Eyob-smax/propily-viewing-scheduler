import type maplibregl from 'maplibre-gl';

export type MapVisualMode = 'map' | 'satellite';

export const ESRI_MAP_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
];

export const ESRI_SATELLITE_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
];

export const ESRI_LABELS_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
];

const MAP_LAYER_ID = 'propily-map-layer';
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
 * Inline MapLibre v8 raster hybrid style using zero-API-key Esri map & imagery layers.
 * style.load fires synchronously, tiles load in 1 HTTP hop, and Map <-> Satellite switching
 * toggles layer visibility without dropping markers or GeoJSON routes.
 */
export function buildHybridMapStyle(
  initialMode: MapVisualMode = 'map',
): maplibregl.StyleSpecification {
  const isSat = initialMode === 'satellite';
  return {
    version: 8,
    sources: {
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
        id: MAP_LAYER_ID,
        type: 'raster',
        source: 'esri-map',
        layout: { visibility: isSat ? 'none' : 'visible' },
      },
      {
        id: SAT_LAYER_ID,
        type: 'raster',
        source: 'esri-satellite',
        layout: { visibility: isSat ? 'visible' : 'none' },
        paint: {
          'raster-saturation': -0.15,
          'raster-contrast': 0.05,
        },
      },
      {
        id: SAT_LABELS_LAYER_ID,
        type: 'raster',
        source: 'esri-labels',
        layout: { visibility: isSat ? 'visible' : 'none' },
        paint: {
          'raster-opacity': 0.92,
        },
      },
    ],
  };
}

/**
 * Switches between Normal Map and Hybrid Satellite (imagery + place labels),
 * updating GeoJSON route casing/line contrast automatically.
 */
export function applyHybridMapMode(
  map: maplibregl.Map,
  mode: MapVisualMode,
  routeLayerIds?: { casingId?: string; lineId?: string },
): void {
  const isSat = mode === 'satellite';

  if (map.getLayer(MAP_LAYER_ID)) {
    map.setLayoutProperty(MAP_LAYER_ID, 'visibility', isSat ? 'none' : 'visible');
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
  initialMode: MapVisualMode = 'map',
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

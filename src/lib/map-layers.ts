import type maplibregl from 'maplibre-gl';

export type MapVisualMode = 'map' | 'satellite';

export const POSITRON_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

const SATELLITE_SOURCE_ID = 'propily-esri-satellite';
const SATELLITE_LAYER_ID = 'propily-esri-satellite-layer';

export interface HybridMapState {
  baseFillLayerIds: string[];
  firstSymbolLayerId: string | undefined;
}

/**
 * Installs Esri World Imagery beneath OpenFreeMap vector roads & labels
 * so toggling between Normal Map and Hybrid Satellite is instantaneous
 * without destroying custom GeoJSON route layers.
 */
export function setupHybridSatelliteLayers(map: maplibregl.Map): HybridMapState {
  const baseLayers = map.getStyle().layers ?? [];
  const firstSymbolLayerId = baseLayers.find((layer) => layer.type === 'symbol')?.id;
  const baseFillLayerIds = baseLayers
    .filter((layer) => layer.type === 'fill' || layer.type === 'background')
    .map((layer) => layer.id);

  if (!map.getSource(SATELLITE_SOURCE_ID)) {
    map.addSource(SATELLITE_SOURCE_ID, {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    });
  }

  if (!map.getLayer(SATELLITE_LAYER_ID)) {
    const insertBefore = baseLayers[0]?.id === 'background' ? baseLayers[1]?.id : baseLayers[0]?.id;

    map.addLayer(
      {
        id: SATELLITE_LAYER_ID,
        type: 'raster',
        source: SATELLITE_SOURCE_ID,
        layout: { visibility: 'none' },
        paint: {
          'raster-saturation': -0.2,
          'raster-contrast': 0.05,
        },
      },
      insertBefore,
    );
  }

  return { baseFillLayerIds, firstSymbolLayerId };
}

/**
 * Switches between Normal Positron map and Hybrid Satellite (imagery + vector roads & labels).
 * Also updates optional route line paint colors so routes stay high-contrast in both modes.
 */
export function applyHybridMapMode(
  map: maplibregl.Map,
  state: HybridMapState,
  mode: MapVisualMode,
  routeLayerIds?: { casingId?: string; lineId?: string },
): void {
  const isSat = mode === 'satellite';

  if (map.getLayer(SATELLITE_LAYER_ID)) {
    map.setLayoutProperty(SATELLITE_LAYER_ID, 'visibility', isSat ? 'visible' : 'none');
  }

  for (const layerId of state.baseFillLayerIds) {
    if (map.getLayer(layerId)) {
      map.setLayoutProperty(layerId, 'visibility', isSat ? 'none' : 'visible');
    }
  }

  if (routeLayerIds?.lineId && map.getLayer(routeLayerIds.lineId)) {
    map.setPaintProperty(routeLayerIds.lineId, 'line-color', isSat ? '#16C784' : '#103F35');
    map.setPaintProperty(routeLayerIds.lineId, 'line-opacity', isSat ? 0.96 : 0.85);
  }

  if (routeLayerIds?.casingId && map.getLayer(routeLayerIds.casingId)) {
    map.setPaintProperty(routeLayerIds.casingId, 'line-opacity', isSat ? 0.72 : 0.0);
  }

  map.getContainer().classList.toggle('propily-map-satellite', isSat);
}

/**
 * Adds a high-contrast GeoJSON route line (with dark casing visible in satellite mode)
 * positioned underneath map text labels so street names stay readable.
 */
export function addRouteLayers(
  map: maplibregl.Map,
  sourceId: string,
  casingLayerId: string,
  lineLayerId: string,
  beforeLayerId?: string,
): void {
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
    map.addLayer(
      {
        id: casingLayerId,
        type: 'line',
        source: sourceId,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#0B2E27',
          'line-width': 5.5,
          'line-opacity': 0,
        },
      },
      beforeLayerId,
    );
  }

  if (!map.getLayer(lineLayerId)) {
    map.addLayer(
      {
        id: lineLayerId,
        type: 'line',
        source: sourceId,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#103F35',
          'line-width': 3,
          'line-dasharray': [2, 2],
          'line-opacity': 0.85,
        },
      },
      beforeLayerId,
    );
  }
}

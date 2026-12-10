'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature, LineString } from 'geojson';
import maplibregl from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigation } from 'lucide-react';
import { FallbackTileMap } from '@/components/FallbackTileMap';
import { MapModeToggle } from '@/components/MapModeToggle';
import type { RouteStopSummary, SmartSuggestionDto } from '@/lib/client-api';
import {
  addRouteLayers,
  applyHybridMapMode,
  buildHybridMapStyle,
  collapseAttributionControl,
  isWebglAvailable,
  type MapVisualMode,
} from '@/lib/map-layers';

const ROUTE_SOURCE_ID = 'suggestion-route-line';
const ROUTE_CASING_ID = 'suggestion-route-casing';
const ROUTE_LAYER_ID = 'suggestion-route-layer';

interface RoutePreviewMapProps {
  suggestion: SmartSuggestionDto;
}

interface StopMarkerSpec {
  kind: 'prev' | 'target' | 'next';
  badge: string;
  stop: RouteStopSummary;
}

function buildMarkerElement(spec: StopMarkerSpec): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.pointerEvents = 'none';

  const pill = document.createElement('div');
  pill.textContent = spec.badge;
  pill.style.padding = '3px 9px';
  pill.style.borderRadius = '9999px';
  pill.style.fontSize = '10px';
  pill.style.fontWeight = '700';
  pill.style.whiteSpace = 'nowrap';
  pill.style.boxShadow = '0 3px 10px rgba(16, 63, 53, 0.28)';
  pill.style.marginBottom = '4px';

  const dot = document.createElement('div');
  dot.style.width = spec.kind === 'target' ? '15px' : '11px';
  dot.style.height = spec.kind === 'target' ? '15px' : '11px';
  dot.style.borderRadius = '9999px';
  dot.style.border = '2.5px solid #ffffff';
  dot.style.boxShadow = '0 1px 4px rgba(0, 0, 0, 0.4)';

  if (spec.kind === 'target') {
    pill.style.background = '#103F35';
    pill.style.color = '#9BE9CA';
    pill.style.border = '1.5px solid #16C784';
    dot.style.background = '#16C784';
  } else if (spec.kind === 'prev') {
    pill.style.background = '#ffffff';
    pill.style.color = '#103F35';
    pill.style.border = '1px solid #D6EDE3';
    dot.style.background = '#4A625B';
  } else {
    pill.style.background = '#ffffff';
    pill.style.color = '#103F35';
    pill.style.border = '1px solid #D6EDE3';
    dot.style.background = '#0EA56B';
  }

  wrap.appendChild(pill);
  wrap.appendChild(dot);
  return wrap;
}

function getOrderedStops(suggestion: SmartSuggestionDto): StopMarkerSpec[] {
  const stops: StopMarkerSpec[] = [];
  if (suggestion.prevStop) {
    stops.push({
      kind: 'prev',
      badge: `Prev · ${suggestion.prevStop.propertyTitle}`,
      stop: suggestion.prevStop,
    });
  }
  stops.push({
    kind: 'target',
    badge: `Suggested · ${suggestion.localStartTime}`,
    stop: suggestion.targetStop,
  });
  if (suggestion.nextStop) {
    stops.push({
      kind: 'next',
      badge: `Next · ${suggestion.nextStop.propertyTitle}`,
      stop: suggestion.nextStop,
    });
  }
  return stops;
}

export function RoutePreviewMap({ suggestion }: RoutePreviewMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const initialCenterRef = useRef<[number, number]>([
    suggestion.targetStop.lng,
    suggestion.targetStop.lat,
  ]);

  const [mapMode, setMapMode] = useState<MapVisualMode>('light');
  const mapModeRef = useRef<MapVisualMode>('light');
  mapModeRef.current = mapMode;

  const [mapReady, setMapReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!isWebglAvailable()) {
      setWebglFailed(true);
      return;
    }

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: buildHybridMapStyle('light'),
        center: initialCenterRef.current,
        zoom: 12.4,
        minZoom: 9,
        maxZoom: 18,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: false,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.on('error', () => {
      // Keep graceful UI even if external tile server is offline
    });

    const onReady = () => {
      addRouteLayers(map, ROUTE_SOURCE_ID, ROUTE_CASING_ID, ROUTE_LAYER_ID, mapModeRef.current);
      collapseAttributionControl(container);
      requestAnimationFrame(() => collapseAttributionControl(container));
      mapRef.current = map;
      setMapReady(true);
    };

    if (map.isStyleLoaded()) {
      onReady();
    } else {
      map.once('style.load', onReady);
    }

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      for (const marker of markersRef.current) marker.remove();
      markersRef.current = [];
      mapRef.current = null;
      setMapReady(false);
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    applyHybridMapMode(map, mapMode, {
      casingId: ROUTE_CASING_ID,
      lineId: ROUTE_LAYER_ID,
    });
  }, [mapReady, mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    for (const marker of markersRef.current) marker.remove();
    markersRef.current = [];

    const specs = getOrderedStops(suggestion);
    const coords: [number, number][] = specs.map((s) => [s.stop.lng, s.stop.lat]);

    for (const spec of specs) {
      const marker = new maplibregl.Marker({
        element: buildMarkerElement(spec),
        anchor: 'bottom',
      })
        .setLngLat([spec.stop.lng, spec.stop.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    const lineFeature: Feature<LineString> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: coords },
    };

    const source = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(lineFeature);
    }

    if (coords.length === 1 && coords[0]) {
      map.easeTo({ center: coords[0], zoom: 13.6, duration: 400 });
    } else if (coords.length > 1) {
      const bounds = new maplibregl.LngLatBounds();
      for (const c of coords) bounds.extend(c);
      map.fitBounds(bounds, { padding: 60, maxZoom: 13.8, duration: 450 });
    }
  }, [mapReady, suggestion]);

  const fallbackPins = useMemo(() => {
    return getOrderedStops(suggestion).map((spec, idx) => ({
      id: `${spec.kind}-${idx}`,
      lat: spec.stop.lat,
      lng: spec.stop.lng,
      label: spec.badge,
      active: spec.kind === 'target',
    }));
  }, [suggestion]);

  if (webglFailed) {
    return (
      <div className="h-64 lg:h-full lg:min-h-[360px] w-full rounded-2xl overflow-hidden border border-[#D6EDE3] bg-[#EFFAF4]">
        <FallbackTileMap
          mode={mapMode}
          onModeChange={setMapMode}
          pins={fallbackPins}
          drawRoute
          togglePosition="top-right"
          badgeText={`${suggestion.agentName} · ${suggestion.localStartTime} ${suggestion.offsetName}`}
        />
      </div>
    );
  }

  return (
    <div className="relative h-64 lg:h-full lg:min-h-[360px] w-full rounded-2xl overflow-hidden border border-[#D6EDE3] bg-[#EFFAF4]">
      <div ref={containerRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-3 left-3 rounded-xl bg-white/90 backdrop-blur-md border border-[#D6EDE3] px-3 py-1.5 text-[11px] font-semibold text-[#103F35] shadow-xs flex items-center gap-1.5">
        <Navigation className="w-3 h-3 text-[#0EA56B]" />
        {suggestion.agentName} · {suggestion.localStartTime} {suggestion.offsetName}
      </div>

      <div className="absolute top-3 right-3 z-10">
        <MapModeToggle mode={mapMode} onChange={setMapMode} />
      </div>
    </div>
  );
}

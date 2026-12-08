'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature, LineString } from 'geojson';
import maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { Navigation } from 'lucide-react';
import type { RouteStopSummary, SmartSuggestionDto } from '@/lib/client-api';

const POSITRON_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const ROUTE_SOURCE_ID = 'suggestion-route-line';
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
  pill.style.padding = '2px 7px';
  pill.style.borderRadius = '9999px';
  pill.style.fontSize = '10px';
  pill.style.fontWeight = '700';
  pill.style.whiteSpace = 'nowrap';
  pill.style.boxShadow = '0 2px 6px rgba(15, 56, 43, 0.2)';
  pill.style.marginBottom = '3px';

  const dot = document.createElement('div');
  dot.style.width = spec.kind === 'target' ? '14px' : '11px';
  dot.style.height = spec.kind === 'target' ? '14px' : '11px';
  dot.style.borderRadius = '9999px';
  dot.style.border = '2.5px solid #ffffff';
  dot.style.boxShadow = '0 1px 4px rgba(0, 0, 0, 0.35)';

  if (spec.kind === 'target') {
    pill.style.background = '#0F382B';
    pill.style.color = '#1ED788';
    dot.style.background = '#1ED788';
  } else if (spec.kind === 'prev') {
    pill.style.background = '#ffffff';
    pill.style.color = '#0F382B';
    pill.style.border = '1px solid #DCEAE3';
    dot.style.background = '#475569';
  } else {
    pill.style.background = '#ffffff';
    pill.style.color = '#0F382B';
    pill.style.border = '1px solid #DCEAE3';
    dot.style.background = '#0D9B5E';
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
  const [mapLoaded, setMapLoaded] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: POSITRON_STYLE_URL,
        center: initialCenterRef.current,
        zoom: 12.2,
        minZoom: 9,
        maxZoom: 16,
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
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: 'Map © OpenFreeMap / OpenStreetMap',
      }),
      'bottom-right',
    );

    map.on('error', () => {
      // Keep graceful UI even if external tile server is offline
    });

    map.once('load', () => {
      if (!map.getSource(ROUTE_SOURCE_ID)) {
        map.addSource(ROUTE_SOURCE_ID, {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: [] },
          },
        });
        map.addLayer({
          id: ROUTE_LAYER_ID,
          type: 'line',
          source: ROUTE_SOURCE_ID,
          paint: {
            'line-color': '#0F382B',
            'line-width': 3,
            'line-dasharray': [2, 2],
            'line-opacity': 0.85,
          },
        });
      }
      mapRef.current = map;
      setMapLoaded(true);
    });

    return () => {
      for (const marker of markersRef.current) {
        marker.remove();
      }
      markersRef.current = [];
      mapRef.current = null;
      setMapLoaded(false);
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    for (const marker of markersRef.current) {
      marker.remove();
    }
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
      geometry: {
        type: 'LineString',
        coordinates: coords,
      },
    };

    const source = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(lineFeature);
    }

    if (coords.length === 1 && coords[0]) {
      map.easeTo({ center: coords[0], zoom: 13.5, duration: 400 });
    } else if (coords.length > 1) {
      const bounds = new maplibregl.LngLatBounds();
      for (const c of coords) {
        bounds.extend(c);
      }
      map.fitBounds(bounds, { padding: 54, maxZoom: 13.8, duration: 450 });
    }
  }, [mapLoaded, suggestion]);

  if (webglFailed) {
    return (
      <div className="h-52 rounded-xl border border-[#DCEAE3] bg-[#F4FAF7] p-4 flex flex-col justify-center items-center text-center gap-2">
        <Navigation className="w-5 h-5 text-[#0D9B5E]" />
        <p className="text-xs font-semibold text-[#0F382B]">
          Route Preview ({suggestion.agentName})
        </p>
        <p className="text-[11px] text-[#0F382B]/70">
          {suggestion.prevStop
            ? `${suggestion.prevStop.propertyTitle} (${suggestion.travelBeforeMinutes}m) → `
            : ''}
          {suggestion.targetStop.propertyTitle}
          {suggestion.nextStop
            ? ` → (${suggestion.travelAfterMinutes}m) ${suggestion.nextStop.propertyTitle}`
            : ''}
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-56 sm:h-64 w-full rounded-xl overflow-hidden border border-[#DCEAE3] bg-[#F4FAF7]">
      <div ref={containerRef} className="w-full h-full" />
      <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-lg bg-white/90 backdrop-blur-xs border border-[#DCEAE3] px-2.5 py-1 text-[11px] font-semibold text-[#0F382B] shadow-xs">
        {suggestion.agentName} · Travel Route
      </div>
    </div>
  );
}

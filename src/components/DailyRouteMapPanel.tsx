'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature, LineString } from 'geojson';
import maplibregl from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Clock, MapPin, Navigation, X } from 'lucide-react';
import { MapModeToggle } from '@/components/MapModeToggle';
import { formatHumanDate, timeStringToMinutes } from '@/lib/calendar-dates';
import type { ViewingDto } from '@/lib/client-api';
import { estimateTravelMinutes, haversineKm } from '@/lib/geo';
import {
  addRouteLayers,
  applyHybridMapMode,
  POSITRON_STYLE_URL,
  setupHybridSatelliteLayers,
  type HybridMapState,
  type MapVisualMode,
} from '@/lib/map-layers';

const ROUTE_SOURCE_ID = 'daily-route-line';
const ROUTE_CASING_ID = 'daily-route-casing';
const ROUTE_LAYER_ID = 'daily-route-layer';
const DEFAULT_LONDON_CENTER: [number, number] = [-0.145, 51.515];

interface DailyRouteMapPanelProps {
  selectedDate: string;
  viewings: ViewingDto[];
  selectedViewingId?: string;
  onSelectViewing: (viewing: ViewingDto) => void;
  onClose: () => void;
}

function buildStopMarker(index: number, viewing: ViewingDto, isSelected: boolean): HTMLElement {
  const wrap = document.createElement('button');
  wrap.type = 'button';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.cursor = 'pointer';
  wrap.style.background = 'transparent';
  wrap.style.border = 'none';
  wrap.style.padding = '0';

  const label = document.createElement('span');
  label.textContent = `${viewing.localStartTime} · ${viewing.propertyPostcode}`;
  label.style.padding = '2px 7px';
  label.style.borderRadius = '9999px';
  label.style.fontSize = '10px';
  label.style.fontWeight = '600';
  label.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  label.style.whiteSpace = 'nowrap';
  label.style.marginBottom = '4px';
  label.style.boxShadow = '0 2px 8px rgba(16, 63, 53, 0.28)';
  label.style.background = isSelected ? '#16C784' : '#ffffff';
  label.style.color = '#103F35';
  label.style.border = isSelected ? '1px solid #103F35' : '1px solid #D6EDE3';

  const circle = document.createElement('span');
  circle.textContent = String(index + 1);
  circle.style.width = isSelected ? '26px' : '22px';
  circle.style.height = isSelected ? '26px' : '22px';
  circle.style.borderRadius = '9999px';
  circle.style.display = 'flex';
  circle.style.alignItems = 'center';
  circle.style.justifyContent = 'center';
  circle.style.fontSize = '11px';
  circle.style.fontWeight = '700';
  circle.style.background = '#103F35';
  circle.style.color = '#9BE9CA';
  circle.style.border = isSelected ? '2.5px solid #16C784' : '2px solid #ffffff';
  circle.style.boxShadow = '0 2px 6px rgba(0, 0, 0, 0.35)';

  wrap.appendChild(label);
  wrap.appendChild(circle);
  return wrap;
}

export function DailyRouteMapPanel({
  selectedDate,
  viewings,
  selectedViewingId,
  onSelectViewing,
  onClose,
}: DailyRouteMapPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const hybridStateRef = useRef<HybridMapState | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const onSelectRef = useRef(onSelectViewing);
  onSelectRef.current = onSelectViewing;

  const [mapMode, setMapMode] = useState<MapVisualMode>('map');
  const [mapLoaded, setMapLoaded] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const dayStops = useMemo(
    () =>
      viewings
        .filter((v) => v.localDate === selectedDate && v.status !== 'cancelled')
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [viewings, selectedDate],
  );

  const routeLegs = useMemo(() => {
    return dayStops.map((stop, idx) => {
      if (idx === 0) return null;
      const prev = dayStops[idx - 1];
      if (!prev) return null;
      const km = haversineKm(
        { lat: prev.propertyLat, lng: prev.propertyLng, propertyId: prev.propertyId },
        { lat: stop.propertyLat, lng: stop.propertyLng, propertyId: stop.propertyId },
      );
      const travelMins = estimateTravelMinutes(
        { lat: prev.propertyLat, lng: prev.propertyLng, propertyId: prev.propertyId },
        { lat: stop.propertyLat, lng: stop.propertyLng, propertyId: stop.propertyId },
      );
      const gapMins =
        timeStringToMinutes(stop.localStartTime) - timeStringToMinutes(prev.localEndTime);
      const tight = gapMins < travelMins && prev.agentId === stop.agentId;
      return {
        km: Number(km.toFixed(1)),
        travelMins,
        gapMins,
        tight,
        sameAgent: prev.agentId === stop.agentId,
      };
    });
  }, [dayStops]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: POSITRON_STYLE_URL,
        center: DEFAULT_LONDON_CENTER,
        zoom: 11.4,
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
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: '© OpenFreeMap / OSM',
      }),
      'bottom-right',
    );
    map.on('error', () => {
      // Keep UI functional even if external tile server is offline
    });

    map.once('load', () => {
      const hybridState = setupHybridSatelliteLayers(map);
      hybridStateRef.current = hybridState;
      addRouteLayers(
        map,
        ROUTE_SOURCE_ID,
        ROUTE_CASING_ID,
        ROUTE_LAYER_ID,
        hybridState.firstSymbolLayerId,
      );
      mapRef.current = map;
      setMapLoaded(true);
    });

    return () => {
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      hybridStateRef.current = null;
      mapRef.current = null;
      setMapLoaded(false);
      map.remove();
    };
  }, []);

  // Apply Normal Map vs Hybrid Satellite toggle immediately
  useEffect(() => {
    const map = mapRef.current;
    const hybridState = hybridStateRef.current;
    if (!map || !hybridState || !mapLoaded) return;
    applyHybridMapMode(map, hybridState, mapMode, {
      casingId: ROUTE_CASING_ID,
      lineId: ROUTE_LAYER_ID,
    });
  }, [mapLoaded, mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    const coords: [number, number][] = [];
    dayStops.forEach((stop, idx) => {
      coords.push([stop.propertyLng, stop.propertyLat]);
      const el = buildStopMarker(idx, stop, stop.id === selectedViewingId);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectRef.current(stop);
      });
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([stop.propertyLng, stop.propertyLat])
        .addTo(map);
      markersRef.current.push(marker);
    });

    const source = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (source) {
      const feature: Feature<LineString> = {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: coords },
      };
      source.setData(feature);
    }

    if (coords.length === 0) {
      map.easeTo({ center: DEFAULT_LONDON_CENTER, zoom: 11.4, duration: 400 });
    } else if (coords.length === 1 && coords[0]) {
      map.easeTo({ center: coords[0], zoom: 13.6, duration: 400 });
    } else {
      const bounds = new maplibregl.LngLatBounds();
      for (const c of coords) bounds.extend(c);
      map.fitBounds(bounds, { padding: 56, maxZoom: 13.8, duration: 450 });
    }
  }, [mapLoaded, dayStops, selectedViewingId]);

  return (
    <aside className="hidden md:flex flex-col w-[330px] xl:w-[370px] shrink-0 h-full bg-white border-l border-[#D6EDE3] animate-drawer-right">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#E7F3ED] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#103F35] flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5 text-[#0EA56B]" />
            London Route View
          </p>
          <p className="text-[11px] text-[#4A625B] truncate">
            {formatHumanDate(selectedDate)} · {dayStops.length}{' '}
            {dayStops.length === 1 ? 'stop' : 'stops'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close route map"
          className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-[#4A625B] hover:bg-[#EFFAF4] hover:text-[#103F35] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live MapLibre Map with Map / Satellite Toggle */}
      <div className="relative h-[270px] shrink-0 bg-[#EFFAF4] border-b border-[#E7F3ED]">
        {webglFailed ? (
          <div className="h-full flex flex-col items-center justify-center px-4 text-center gap-1.5 text-xs text-[#4A625B]">
            <MapPin className="w-5 h-5 text-[#0EA56B]" />
            <p className="font-semibold text-[#103F35]">Interactive London Route</p>
            <p className="text-[11px]">WebGL unavailable — route timeline shown below.</p>
          </div>
        ) : (
          <>
            <div ref={containerRef} className="w-full h-full" />
            <div className="absolute top-2.5 right-2.5 z-10">
              <MapModeToggle mode={mapMode} onChange={setMapMode} compact />
            </div>
          </>
        )}
      </div>

      {/* Chronological Stop List with Travel Gaps */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
        {dayStops.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D6EDE3] bg-[#EFFAF4]/50 p-5 text-center space-y-1">
            <p className="text-xs font-semibold text-[#103F35]">No active stops on this day</p>
            <p className="text-[11px] text-[#4A625B]">
              Click any date on the calendar to preview its London viewing route.
            </p>
          </div>
        ) : (
          dayStops.map((stop, idx) => {
            const leg = routeLegs[idx];
            const isSelected = stop.id === selectedViewingId;
            return (
              <div key={stop.id} className="space-y-1.5">
                {leg && leg.sameAgent && (
                  <div
                    className={`mx-3 flex items-center justify-between rounded-lg px-2.5 py-1 text-[10px] font-medium ${
                      leg.tight
                        ? 'bg-amber-50 border border-amber-200 text-amber-800'
                        : 'bg-[#EFFAF4] text-[#4A625B]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {leg.tight ? (
                        <AlertTriangle className="w-3 h-3 text-amber-600" />
                      ) : (
                        <Navigation className="w-2.5 h-2.5 text-[#0EA56B]" />
                      )}
                      {leg.km === 0 ? 'Same building' : `~${leg.travelMins}m · ${leg.km} km`}
                    </span>
                    <span className="font-mono-tabular">
                      {leg.gapMins >= 0 ? `${leg.gapMins}m gap` : 'Overlap'}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onSelectViewing(stop)}
                  className={`w-full text-left rounded-xl border p-3 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#103F35] bg-[#EFFAF4] ring-1 ring-[#16C784]/50'
                      : 'border-[#E7F3ED] bg-white hover:border-[#16C784] hover:bg-[#EFFAF4]/40'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#103F35] text-[#9BE9CA] text-[11px] font-bold mt-0.5">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-[11px] font-semibold text-[#0EA56B] inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {stop.localStartTime} – {stop.localEndTime}
                        </span>
                        <span className="font-mono-tabular text-[10px] font-semibold rounded-md bg-[#EFFAF4] border border-[#D6EDE3] px-1.5 py-0.5 text-[#103F35]">
                          {stop.propertyPostcode}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[#103F35] truncate mt-1">
                        {stop.propertyTitle}
                      </p>
                      <p className="text-[11px] text-[#4A625B] truncate">
                        {stop.agentName.split(' ')[0]} · {stop.applicantName}
                      </p>
                    </div>
                  </div>
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { MapModeToggle } from '@/components/MapModeToggle';
import {
  applyHybridMapMode,
  POSITRON_STYLE_URL,
  setupHybridSatelliteLayers,
  type HybridMapState,
  type MapVisualMode,
} from '@/lib/map-layers';

interface PropertyPinMapProps {
  lat: number;
  lng: number;
  title: string;
  postcode: string;
  heightClass?: string;
}

export function PropertyPinMap({
  lat,
  lng,
  title,
  postcode,
  heightClass = 'h-48',
}: PropertyPinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const hybridStateRef = useRef<HybridMapState | null>(null);
  const [mapMode, setMapMode] = useState<MapVisualMode>('map');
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
        center: [lng, lat],
        zoom: 14.5,
        minZoom: 11,
        maxZoom: 18,
        scrollZoom: false,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: false,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    map.touchZoomRotate.disableRotation();
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: '© OpenFreeMap / OSM',
      }),
      'bottom-right',
    );
    map.on('error', () => {
      // Keep clean UI if external tile server is unreachable
    });

    map.once('load', () => {
      hybridStateRef.current = setupHybridSatelliteLayers(map);
      mapRef.current = map;
      setMapLoaded(true);
    });

    const el = document.createElement('div');
    el.style.display = 'flex';
    el.style.flexDirection = 'column';
    el.style.alignItems = 'center';

    const pill = document.createElement('div');
    pill.textContent = postcode;
    pill.style.padding = '3px 9px';
    pill.style.borderRadius = '9999px';
    pill.style.background = '#103F35';
    pill.style.color = '#9BE9CA';
    pill.style.fontSize = '10px';
    pill.style.fontWeight = '700';
    pill.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
    pill.style.boxShadow = '0 4px 12px rgba(16, 63, 53, 0.35)';
    pill.style.marginBottom = '4px';
    pill.style.border = '1px solid #16C784';

    const pin = document.createElement('div');
    pin.style.width = '16px';
    pin.style.height = '16px';
    pin.style.borderRadius = '9999px';
    pin.style.background = '#16C784';
    pin.style.border = '3px solid #ffffff';
    pin.style.boxShadow = '0 2px 10px rgba(16, 63, 53, 0.45)';

    el.appendChild(pill);
    el.appendChild(pin);

    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat([lng, lat])
      .addTo(map);

    return () => {
      marker.remove();
      hybridStateRef.current = null;
      mapRef.current = null;
      setMapLoaded(false);
      map.remove();
    };
  }, [lat, lng, postcode]);

  useEffect(() => {
    const map = mapRef.current;
    const hybridState = hybridStateRef.current;
    if (!map || !hybridState || !mapLoaded) return;
    applyHybridMapMode(map, hybridState, mapMode);
  }, [mapLoaded, mapMode]);

  if (webglFailed) {
    return (
      <div
        className={`w-full ${heightClass} bg-[#103F35] text-white flex flex-col items-center justify-center gap-1.5 px-4 text-center`}
      >
        <MapPin className="w-5 h-5 text-[#16C784]" />
        <p className="text-xs font-semibold">{title}</p>
        <span className="font-mono-tabular text-[11px] text-[#9BE9CA]">{postcode}</span>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} bg-[#EFFAF4] overflow-hidden`}>
      <div ref={containerRef} className="w-full h-full" />
      <div className="absolute bottom-2.5 left-2.5 z-10">
        <MapModeToggle mode={mapMode} onChange={setMapMode} compact />
      </div>
    </div>
  );
}

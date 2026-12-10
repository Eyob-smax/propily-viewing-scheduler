'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FallbackTileMap } from '@/components/FallbackTileMap';
import { MapModeToggle } from '@/components/MapModeToggle';
import {
  applyHybridMapMode,
  buildHybridMapStyle,
  collapseAttributionControl,
  isWebglAvailable,
  type MapVisualMode,
} from '@/lib/map-layers';

interface PropertyPinMapProps {
  lat: number;
  lng: number;
  title: string;
  postcode: string;
  heightClass?: string;
}

export function PropertyPinMap({ lat, lng, postcode, heightClass = 'h-48' }: PropertyPinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapMode, setMapMode] = useState<MapVisualMode>('light');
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
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.on('error', () => {
      // Keep clean UI if external tile server is unreachable
    });

    const onReady = () => {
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

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      marker.remove();
      mapRef.current = null;
      setMapReady(false);
      map.remove();
    };
  }, [lat, lng, postcode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    applyHybridMapMode(map, mapMode);
  }, [mapReady, mapMode]);

  const fallbackPins = useMemo(
    () => [
      {
        id: 'pin',
        lat,
        lng,
        label: postcode,
        active: true,
      },
    ],
    [lat, lng, postcode],
  );

  if (webglFailed) {
    return (
      <div className={`w-full ${heightClass} bg-[#EFFAF4] overflow-hidden`}>
        <FallbackTileMap
          mode={mapMode}
          onModeChange={setMapMode}
          pins={fallbackPins}
          togglePosition="bottom-left"
          compactToggle
        />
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

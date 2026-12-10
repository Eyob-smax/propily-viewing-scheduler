'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FallbackTileMap } from '@/components/FallbackTileMap';
import { MapModeToggle } from '@/components/MapModeToggle';
import type { PropertyDto } from '@/lib/client-api';
import {
  applyHybridMapMode,
  buildHybridMapStyle,
  collapseAttributionControl,
  isWebglAvailable,
  type MapVisualMode,
} from '@/lib/map-layers';

const DEFAULT_LONDON_CENTER: [number, number] = [-0.145, 51.515];

interface PortfolioMapProps {
  properties: PropertyDto[];
  selectedPropertyId: string | null;
  onSelectProperty: (id: string) => void;
}

export function PortfolioMap({
  properties,
  selectedPropertyId,
  onSelectProperty,
}: PortfolioMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const onSelectRef = useRef(onSelectProperty);
  onSelectRef.current = onSelectProperty;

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
        center: DEFAULT_LONDON_CENTER,
        zoom: 11.8,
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
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.on('error', () => {
      // Ignore tile load errors gracefully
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

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      mapRef.current = null;
      setMapReady(false);
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    applyHybridMapMode(map, mapMode);
  }, [mapReady, mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    for (const prop of properties) {
      const isSelected = prop.id === selectedPropertyId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.display = 'flex';
      btn.style.flexDirection = 'column';
      btn.style.alignItems = 'center';
      btn.style.background = 'transparent';
      btn.style.border = 'none';
      btn.style.padding = '0';
      btn.style.cursor = 'pointer';

      const pill = document.createElement('span');
      pill.textContent = `£${prop.rentPcm.toLocaleString('en-GB')} · ${prop.postcode}`;
      pill.style.padding = '4px 9px';
      pill.style.borderRadius = '9999px';
      pill.style.fontSize = '11px';
      pill.style.fontWeight = '700';
      pill.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
      pill.style.whiteSpace = 'nowrap';
      pill.style.marginBottom = '4px';
      pill.style.transition = 'transform 150ms ease';
      pill.style.boxShadow = isSelected
        ? '0 6px 18px rgba(16, 63, 53, 0.42)'
        : '0 2px 8px rgba(16, 63, 53, 0.24)';
      pill.style.background = isSelected ? '#103F35' : '#ffffff';
      pill.style.color = isSelected ? '#9BE9CA' : '#103F35';
      pill.style.border = isSelected ? '2px solid #16C784' : '1px solid #D6EDE3';

      const dot = document.createElement('span');
      dot.style.width = isSelected ? '14px' : '10px';
      dot.style.height = isSelected ? '14px' : '10px';
      dot.style.borderRadius = '9999px';
      dot.style.background = isSelected ? '#16C784' : '#103F35';
      dot.style.border = '2.5px solid #ffffff';
      dot.style.boxShadow = '0 1px 5px rgba(0, 0, 0, 0.4)';

      btn.appendChild(pill);
      btn.appendChild(dot);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectRef.current(prop.id);
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: 'bottom' })
        .setLngLat([prop.lng, prop.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    const selected = properties.find((p) => p.id === selectedPropertyId);
    if (selected) {
      map.easeTo({ center: [selected.lng, selected.lat], zoom: 14.2, duration: 450 });
    } else if (properties.length === 1 && properties[0]) {
      map.easeTo({ center: [properties[0].lng, properties[0].lat], zoom: 13.8, duration: 400 });
    } else if (properties.length > 1) {
      const bounds = new maplibregl.LngLatBounds();
      for (const p of properties) bounds.extend([p.lng, p.lat]);
      map.fitBounds(bounds, { padding: 64, maxZoom: 13.8, duration: 450 });
    }
  }, [mapReady, properties, selectedPropertyId]);

  const fallbackPins = useMemo(
    () =>
      properties.map((prop) => ({
        id: prop.id,
        lat: prop.lat,
        lng: prop.lng,
        label: `£${prop.rentPcm.toLocaleString('en-GB')} · ${prop.postcode}`,
        active: prop.id === selectedPropertyId,
        onClick: () => onSelectProperty(prop.id),
      })),
    [properties, selectedPropertyId, onSelectProperty],
  );

  if (webglFailed) {
    return (
      <div className="h-full min-h-[360px] w-full rounded-2xl overflow-hidden border border-[#D6EDE3] bg-[#EFFAF4]">
        <FallbackTileMap
          mode={mapMode}
          onModeChange={setMapMode}
          pins={fallbackPins}
          togglePosition="top-right"
          badgeText={`London Portfolio · ${properties.length} ${properties.length === 1 ? 'listing' : 'listings'}`}
        />
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-[360px] w-full rounded-2xl overflow-hidden border border-[#D6EDE3] bg-[#EFFAF4]">
      <div ref={containerRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-3 left-3 rounded-xl bg-white/90 backdrop-blur-md border border-[#D6EDE3] px-3 py-1.5 text-[11px] font-semibold text-[#103F35] shadow-xs">
        London Portfolio · {properties.length} {properties.length === 1 ? 'listing' : 'listings'}
      </div>

      <div className="absolute top-3 right-3 z-10">
        <MapModeToggle mode={mapMode} onChange={setMapMode} />
      </div>
    </div>
  );
}

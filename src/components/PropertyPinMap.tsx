'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';

const POSITRON_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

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
        zoom: 14.3,
        minZoom: 11,
        maxZoom: 17,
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
    pill.style.boxShadow = '0 4px 12px rgba(16, 63, 53, 0.3)';
    pill.style.marginBottom = '4px';

    const pin = document.createElement('div');
    pin.style.width = '16px';
    pin.style.height = '16px';
    pin.style.borderRadius = '9999px';
    pin.style.background = '#16C784';
    pin.style.border = '3px solid #ffffff';
    pin.style.boxShadow = '0 2px 10px rgba(16, 63, 53, 0.35)';

    el.appendChild(pill);
    el.appendChild(pin);

    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat([lng, lat])
      .addTo(map);

    return () => {
      marker.remove();
      map.remove();
    };
  }, [lat, lng, postcode]);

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
    </div>
  );
}

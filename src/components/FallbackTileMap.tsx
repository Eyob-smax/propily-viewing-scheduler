'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MapModeToggle } from '@/components/MapModeToggle';
import {
  ESRI_LABELS_TILES,
  ESRI_LIGHT_BASE_TILES,
  ESRI_LIGHT_LABELS_TILES,
  ESRI_MAP_TILES,
  ESRI_SATELLITE_TILES,
  type MapVisualMode,
} from '@/lib/map-layers';

export interface FallbackMapPin {
  id: string;
  lat: number;
  lng: number;
  label: string;
  number?: number;
  active?: boolean;
  onClick?: () => void;
}

interface FallbackTileMapProps {
  mode: MapVisualMode;
  onModeChange: (mode: MapVisualMode) => void;
  pins: FallbackMapPin[];
  drawRoute?: boolean;
  togglePosition?: 'top-right' | 'bottom-left';
  compactToggle?: boolean;
  badgeText?: string;
}

const TILE_SIZE = 256;
const DEFAULT_CENTER_LAT = 51.508;
const DEFAULT_CENTER_LNG = -0.145;

function lngLatToWorldPx(lng: number, lat: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clampedSin = Math.min(0.9999, Math.max(-0.9999, sinLat));
  const y = (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function chooseFitZoom(
  pins: FallbackMapPin[],
  width: number,
  height: number,
): { zoom: number; centerLat: number; centerLng: number } {
  if (pins.length === 0) {
    return { zoom: 12, centerLat: DEFAULT_CENTER_LAT, centerLng: DEFAULT_CENTER_LNG };
  }
  if (pins.length === 1 && pins[0]) {
    return { zoom: 14, centerLat: pins[0].lat, centerLng: pins[0].lng };
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of pins) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }

  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;
  const padW = Math.max(120, width - 120);
  const padH = Math.max(100, height - 100);

  for (let z = 15; z >= 11; z -= 1) {
    const nw = lngLatToWorldPx(minLng, maxLat, z);
    const se = lngLatToWorldPx(maxLng, minLat, z);
    if (Math.abs(se.x - nw.x) <= padW && Math.abs(se.y - nw.y) <= padH) {
      return { zoom: z, centerLat, centerLng };
    }
  }
  return { zoom: 11, centerLat, centerLng };
}

export function FallbackTileMap({
  mode,
  onModeChange,
  pins,
  drawRoute = false,
  togglePosition = 'top-right',
  compactToggle = false,
  badgeText,
}: FallbackTileMapProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 480, height: 320 });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(() => {
    const fitted = chooseFitZoom(pins, size.width, size.height);
    const zoom = mode === 'light' ? Math.min(fitted.zoom, 16) : fitted.zoom;
    const centerWorld = lngLatToWorldPx(fitted.centerLng, fitted.centerLat, zoom);
    const topLeftWorldX = centerWorld.x - size.width / 2;
    const topLeftWorldY = centerWorld.y - size.height / 2;

    const minTileX = Math.floor(topLeftWorldX / TILE_SIZE);
    const maxTileX = Math.floor((topLeftWorldX + size.width) / TILE_SIZE);
    const minTileY = Math.floor(topLeftWorldY / TILE_SIZE);
    const maxTileY = Math.floor((topLeftWorldY + size.height) / TILE_SIZE);
    const numTiles = 2 ** zoom;

    const tiles: Array<{ key: string; x: number; y: number; left: number; top: number }> = [];
    for (let tx = minTileX; tx <= maxTileX; tx += 1) {
      for (let ty = minTileY; ty <= maxTileY; ty += 1) {
        if (ty < 0 || ty >= numTiles) continue;
        const wrappedX = ((tx % numTiles) + numTiles) % numTiles;
        tiles.push({
          key: `${zoom}-${tx}-${ty}`,
          x: wrappedX,
          y: ty,
          left: tx * TILE_SIZE - topLeftWorldX,
          top: ty * TILE_SIZE - topLeftWorldY,
        });
      }
    }

    const projectedPins = pins.map((p) => {
      const world = lngLatToWorldPx(p.lng, p.lat, zoom);
      return {
        pin: p,
        left: world.x - topLeftWorldX,
        top: world.y - topLeftWorldY,
      };
    });

    return { zoom, tiles, projectedPins };
  }, [mode, pins, size.width, size.height]);

  const isSat = mode === 'satellite';
  const linePoints = layout.projectedPins.map((p) => `${p.left},${p.top}`).join(' ');

  return (
    <div ref={boxRef} className="relative w-full h-full overflow-hidden bg-[#EFFAF4] select-none">
      {/* Slippy Tile Grid (100% 2D HTML/CSS, zero WebGL required) */}
      <div className="absolute inset-0 pointer-events-none">
        {layout.tiles.map((t) => {
          const fill = (tpl: string) =>
            tpl
              .replace('{z}', String(layout.zoom))
              .replace('{x}', String(t.x))
              .replace('{y}', String(t.y));

          const lightBaseUrl = fill(ESRI_LIGHT_BASE_TILES[0] ?? '');
          const lightLabelsUrl = fill(ESRI_LIGHT_LABELS_TILES[0] ?? '');
          const streetsUrl = fill(ESRI_MAP_TILES[0] ?? '');
          const satUrl = fill(ESRI_SATELLITE_TILES[0] ?? '');
          const satLabelsUrl = fill(ESRI_LABELS_TILES[0] ?? '');

          return (
            <div
              key={t.key}
              style={{
                position: 'absolute',
                left: `${t.left}px`,
                top: `${t.top}px`,
                width: `${TILE_SIZE}px`,
                height: `${TILE_SIZE}px`,
              }}
            >
              {mode === 'light' ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={lightBaseUrl}
                    src={lightBaseUrl}
                    alt=""
                    width={TILE_SIZE}
                    height={TILE_SIZE}
                    className="block w-full h-full object-cover"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={lightLabelsUrl}
                    src={lightLabelsUrl}
                    alt=""
                    width={TILE_SIZE}
                    height={TILE_SIZE}
                    className="absolute inset-0 block w-full h-full object-cover"
                  />
                </>
              ) : mode === 'streets' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={streetsUrl}
                  src={streetsUrl}
                  alt=""
                  width={TILE_SIZE}
                  height={TILE_SIZE}
                  className="block w-full h-full object-cover"
                />
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={satUrl}
                    src={satUrl}
                    alt=""
                    width={TILE_SIZE}
                    height={TILE_SIZE}
                    className="block w-full h-full object-cover"
                    style={{ filter: 'saturate(0.85) contrast(1.05)' }}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={satLabelsUrl}
                    src={satLabelsUrl}
                    alt=""
                    width={TILE_SIZE}
                    height={TILE_SIZE}
                    className="absolute inset-0 block w-full h-full object-cover opacity-90"
                  />
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* SVG Route Polyline */}
      {drawRoute && layout.projectedPins.length > 1 && (
        <svg
          width={size.width}
          height={size.height}
          className="absolute inset-0 pointer-events-none"
        >
          <polyline
            points={linePoints}
            fill="none"
            stroke={isSat ? '#0B2E27' : '#FFFFFF'}
            strokeWidth={6}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isSat ? 0.85 : 0.92}
          />
          <polyline
            points={linePoints}
            fill="none"
            stroke={isSat ? '#16C784' : '#103F35'}
            strokeWidth={3.5}
            strokeDasharray="6 5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* Interactive Pin Markers */}
      {layout.projectedPins.map(({ pin, left, top }) => (
        <button
          key={pin.id}
          type="button"
          onClick={pin.onClick}
          style={{
            position: 'absolute',
            left: `${left}px`,
            top: `${top}px`,
            transform: 'translate(-50%, -100%)',
          }}
          className={`z-10 flex flex-col items-center bg-transparent border-0 p-0 ${
            pin.onClick ? 'cursor-pointer' : 'pointer-events-none'
          }`}
        >
          <span
            className={`mb-1 whitespace-nowrap rounded-full px-2 py-0.5 font-mono-tabular text-[10px] font-bold shadow-md ${
              pin.active
                ? 'bg-[#103F35] text-[#9BE9CA] border border-[#16C784]'
                : 'bg-white text-[#103F35] border border-[#D6EDE3]'
            }`}
          >
            {pin.label}
          </span>
          {pin.number !== undefined ? (
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full bg-[#103F35] text-[#9BE9CA] text-[11px] font-bold shadow-md ${
                pin.active ? 'border-2 border-[#16C784]' : 'border-2 border-white'
              }`}
            >
              {pin.number}
            </span>
          ) : (
            <span
              className={`h-3.5 w-3.5 rounded-full border-2 border-white shadow-md ${
                pin.active ? 'bg-[#16C784]' : 'bg-[#103F35]'
              }`}
            />
          )}
        </button>
      ))}

      {/* Optional Badge */}
      {badgeText && (
        <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-xl bg-white/90 backdrop-blur-md border border-[#D6EDE3] px-3 py-1.5 text-[11px] font-semibold text-[#103F35] shadow-xs">
          {badgeText}
        </div>
      )}

      {/* Light / Streets / Satellite Toggle */}
      <div
        className={`absolute z-20 ${
          togglePosition === 'bottom-left' ? 'bottom-2.5 left-2.5' : 'top-3 right-3'
        }`}
      >
        <MapModeToggle mode={mode} onChange={onModeChange} compact={compactToggle} />
      </div>

      {/* Attribution Pill */}
      <div className="pointer-events-none absolute bottom-1.5 right-2 z-20 rounded-full bg-white/85 px-2 py-0.5 text-[9px] font-medium text-[#4A625B]">
        © Esri · OSM
      </div>
    </div>
  );
}

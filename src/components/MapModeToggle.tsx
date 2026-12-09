'use client';

import { Map as MapIcon, Satellite } from 'lucide-react';
import type { MapVisualMode } from '@/lib/map-layers';

interface MapModeToggleProps {
  mode: MapVisualMode;
  onChange: (mode: MapVisualMode) => void;
  compact?: boolean;
}

export function MapModeToggle({ mode, onChange, compact = false }: MapModeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Map layer mode"
      className="inline-flex items-center rounded-xl bg-white/92 backdrop-blur-md border border-[#D6EDE3] p-0.5 shadow-sm"
    >
      <button
        type="button"
        aria-pressed={mode === 'map'}
        onClick={() => onChange('map')}
        className={`inline-flex items-center gap-1 rounded-[9px] font-semibold transition-all cursor-pointer ${
          compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        } ${
          mode === 'map'
            ? 'bg-[#103F35] text-white shadow-xs'
            : 'text-[#4A625B] hover:text-[#103F35]'
        }`}
      >
        <MapIcon
          className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} ${
            mode === 'map' ? 'text-[#16C784]' : ''
          }`}
        />
        Map
      </button>

      <button
        type="button"
        aria-pressed={mode === 'satellite'}
        onClick={() => onChange('satellite')}
        className={`inline-flex items-center gap-1 rounded-[9px] font-semibold transition-all cursor-pointer ${
          compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        } ${
          mode === 'satellite'
            ? 'bg-[#103F35] text-white shadow-xs'
            : 'text-[#4A625B] hover:text-[#103F35]'
        }`}
      >
        <Satellite
          className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} ${
            mode === 'satellite' ? 'text-[#16C784]' : ''
          }`}
        />
        Satellite
      </button>
    </div>
  );
}

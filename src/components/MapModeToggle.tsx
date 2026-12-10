'use client';

import { Layers, Map as MapIcon, Satellite } from 'lucide-react';
import type { MapVisualMode } from '@/lib/map-layers';

interface MapModeToggleProps {
  mode: MapVisualMode;
  onChange: (mode: MapVisualMode) => void;
  compact?: boolean;
}

const MODES: Array<{
  id: MapVisualMode;
  label: string;
  Icon: typeof Layers;
}> = [
  { id: 'light', label: 'Light', Icon: Layers },
  { id: 'streets', label: 'Streets', Icon: MapIcon },
  { id: 'satellite', label: 'Satellite', Icon: Satellite },
];

export function MapModeToggle({ mode, onChange, compact = false }: MapModeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Map layer mode"
      className="inline-flex items-center rounded-xl bg-white/92 backdrop-blur-md border border-[#D6EDE3] p-0.5 shadow-sm"
    >
      {MODES.map(({ id, label, Icon }) => {
        const active = mode === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(id)}
            className={`inline-flex items-center gap-1 rounded-[9px] font-semibold transition-all cursor-pointer ${
              compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[11px]'
            } ${
              active ? 'bg-[#103F35] text-white shadow-xs' : 'text-[#4A625B] hover:text-[#103F35]'
            }`}
          >
            <Icon
              className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} ${active ? 'text-[#16C784]' : ''}`}
            />
            {label}
          </button>
        );
      })}
    </div>
  );
}

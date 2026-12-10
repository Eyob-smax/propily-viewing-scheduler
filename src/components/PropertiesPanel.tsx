'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import {
  BedDouble,
  CalendarPlus,
  MapPin,
  PoundSterling,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { PropertyDto, ViewingDto } from '@/lib/client-api';

const PortfolioMap = dynamic(() => import('./PortfolioMap').then((mod) => mod.PortfolioMap), {
  ssr: false,
  loading: () => (
    <div className="h-full min-h-[360px] rounded-2xl border border-[#D6EDE3] bg-[#EFFAF4] animate-pulse" />
  ),
});

interface PropertiesPanelProps {
  properties: PropertyDto[];
  viewings: ViewingDto[];
  canEdit: boolean;
  onBookProperty: (propertyId: string) => void;
  onSuggestProperty: (propertyId: string) => void;
}

export function PropertiesPanel({
  properties,
  viewings,
  canEdit,
  onBookProperty,
  onSuggestProperty,
}: PropertiesPanelProps) {
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);

  const avgRent = useMemo(() => {
    if (properties.length === 0) return 0;
    const sum = properties.reduce((acc, p) => acc + p.rentPcm, 0);
    return Math.round(sum / properties.length);
  }, [properties]);

  const weeklyActiveTotal = useMemo(
    () => viewings.filter((v) => v.status !== 'cancelled').length,
    [viewings],
  );

  return (
    <div data-tour="portfolio-view" className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#EFFAF4]/60">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Top KPI Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#103F35]">Managed Portfolio</h2>
            <p className="text-xs text-[#4A625B] flex items-center gap-1.5 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0EA56B]" />
              Row-Level Security enforces strict agency &amp; landlord visibility.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl bg-white border border-[#D6EDE3] px-3 py-1.5 text-xs">
              <span className="text-[#4A625B]">Listings: </span>
              <strong className="font-mono-tabular text-[#103F35]">{properties.length}</strong>
            </div>
            {selectedPropertyId && (
              <button
                type="button"
                onClick={() => setSelectedPropertyId(null)}
                className="rounded-xl bg-white border border-[#D6EDE3] hover:border-[#16C784] px-3 py-1.5 text-xs font-semibold text-[#103F35] cursor-pointer"
              >
                Show all on map
              </button>
            )}
            <div className="rounded-xl bg-white border border-[#D6EDE3] px-3 py-1.5 text-xs">
              <span className="text-[#4A625B]">Week viewings: </span>
              <strong className="font-mono-tabular text-[#0EA56B]">{weeklyActiveTotal}</strong>
            </div>
            {avgRent > 0 && (
              <div className="rounded-xl bg-white border border-[#D6EDE3] px-3 py-1.5 text-xs">
                <span className="text-[#4A625B]">Avg rent: </span>
                <strong className="font-mono-tabular text-[#103F35]">
                  £{avgRent.toLocaleString('en-GB')}
                </strong>
              </div>
            )}
          </div>
        </div>

        {/* Split Portfolio Grid + Interactive London Map */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-3">
            {properties.map((prop) => {
              const activeCount = viewings.filter(
                (v) => v.propertyId === prop.id && v.status !== 'cancelled',
              ).length;
              const isSelected = prop.id === selectedPropertyId;

              return (
                <div
                  key={prop.id}
                  onClick={() =>
                    setSelectedPropertyId((prev) => (prev === prop.id ? null : prop.id))
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedPropertyId((prev) => (prev === prop.id ? null : prop.id));
                    }
                  }}
                  className={`rounded-2xl bg-white border p-4 transition-all cursor-pointer space-y-3.5 ${
                    isSelected
                      ? 'border-[#103F35] ring-2 ring-[#16C784]/35 shadow-sm'
                      : 'border-[#D6EDE3] hover:border-[#16C784]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-sm sm:text-base text-[#103F35]">
                        {prop.title}
                      </h3>
                      <span className="font-mono-tabular rounded-lg bg-[#EFFAF4] border border-[#D6EDE3] px-2 py-0.5 text-[11px] font-bold text-[#103F35] shrink-0">
                        {prop.postcode}
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-[#4A625B] flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0EA56B] shrink-0 mt-0.5" />
                      <span>{prop.address}</span>
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-[#103F35]">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#EFFAF4] px-2.5 py-1">
                        <BedDouble className="w-3.5 h-3.5 text-[#0EA56B]" />
                        {prop.bedrooms} bed
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#EFFAF4] px-2.5 py-1 font-mono-tabular font-semibold">
                        <PoundSterling className="w-3.5 h-3.5 text-[#0EA56B]" />
                        {prop.rentPcm.toLocaleString('en-GB')} pcm
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#4A625B] ml-auto">
                        {activeCount} {activeCount === 1 ? 'viewing' : 'viewings'} this week
                      </span>
                    </div>
                  </div>

                  {canEdit ? (
                    <div className="pt-3 border-t border-[#E7F3ED] flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSuggestProperty(prop.id);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EFFAF4] hover:bg-[#16C784]/25 border border-[#D6EDE3] text-[#103F35] font-semibold text-xs py-2 px-3 transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#0EA56B]" />
                        Smart Suggest
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onBookProperty(prop.id);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#103F35] hover:bg-[#0B2E27] text-white font-semibold text-xs py-2 px-3 transition-colors cursor-pointer"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 text-[#16C784]" />
                        Book
                      </button>
                    </div>
                  ) : (
                    <div className="pt-2.5 border-t border-[#E7F3ED] text-[11px] text-[#4A625B]">
                      Read-only landlord portfolio listing
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-7 lg:sticky lg:top-4 h-[420px] lg:h-[580px]">
            <PortfolioMap
              properties={properties}
              selectedPropertyId={selectedPropertyId}
              onSelectProperty={(id) => setSelectedPropertyId((prev) => (prev === id ? null : id))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

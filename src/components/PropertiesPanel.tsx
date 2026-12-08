'use client';

import { BedDouble, CalendarPlus, MapPin, PoundSterling, Sparkles } from 'lucide-react';
import type { PropertyDto, ViewingDto } from '@/lib/client-api';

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
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[#0F382B]">Managed Properties</h2>
          <p className="text-xs text-[#0F382B]/70">
            Strictly scoped by PostgreSQL Row-Level Security to your agency and role.
          </p>
        </div>
        <span className="rounded-full bg-white border border-[#DCEAE3] px-3 py-1 text-xs font-semibold text-[#0F382B]">
          {properties.length} {properties.length === 1 ? 'property' : 'properties'} visible
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {properties.map((prop) => {
          const activeCount = viewings.filter(
            (v) => v.propertyId === prop.id && v.status !== 'cancelled',
          ).length;

          return (
            <div
              key={prop.id}
              className="rounded-2xl bg-white border border-[#DCEAE3] p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-base text-[#0F382B]">{prop.title}</h3>
                  <span className="rounded-full bg-[#F4FAF7] border border-[#DCEAE3] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F382B] shrink-0">
                    {prop.postcode}
                  </span>
                </div>

                <p className="mt-1.5 text-xs text-[#0F382B]/70 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0D9B5E] shrink-0 mt-0.5" />
                  <span>{prop.address}</span>
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-medium text-[#0F382B]/80">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#F4FAF7] px-2.5 py-1">
                    <BedDouble className="w-3.5 h-3.5 text-[#0D9B5E]" />
                    {prop.bedrooms} bed
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#F4FAF7] px-2.5 py-1">
                    <PoundSterling className="w-3.5 h-3.5 text-[#0D9B5E]" />
                    {prop.rentPcm.toLocaleString('en-GB')} pcm
                  </span>
                  <span className="text-[11px] text-[#0F382B]/60">{activeCount} this week</span>
                </div>
              </div>

              {canEdit ? (
                <div className="pt-3 border-t border-[#DCEAE3]/80 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSuggestProperty(prop.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1ED788]/20 hover:bg-[#1ED788]/30 text-[#0F382B] font-semibold text-xs py-2 px-3 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#0D9B5E]" />
                    Smart Suggest
                  </button>
                  <button
                    type="button"
                    onClick={() => onBookProperty(prop.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F382B] hover:bg-[#164B3A] text-white font-semibold text-xs py-2 px-3 transition-colors cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Book
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-[#DCEAE3]/80 text-[11px] text-[#0F382B]/60">
                  Read-only landlord portfolio view
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

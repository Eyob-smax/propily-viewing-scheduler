'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Clock, Map as MapIcon, MapPin, Sparkles, UserCheck, X } from 'lucide-react';
import { shiftLocalDate, todayLondonDate } from '@/lib/calendar-dates';
import {
  ApiClientError,
  apiFetch,
  type PropertyDto,
  type SmartSuggestionDto,
} from '@/lib/client-api';

const RoutePreviewMap = dynamic(
  () => import('./RoutePreviewMap').then((mod) => mod.RoutePreviewMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-56 sm:h-64 w-full rounded-xl border border-[#DCEAE3] bg-[#F4FAF7] animate-pulse" />
    ),
  },
);

interface SmartSuggestionsModalProps {
  properties: PropertyDto[];
  initialPropertyId?: string;
  initialDate: string;
  onClose: () => void;
  onPickSuggestion: (suggestion: SmartSuggestionDto, propertyId: string) => void;
}

interface SuggestionsResponse {
  property: PropertyDto;
  suggestions: SmartSuggestionDto[];
  dstTransition: 'spring_forward' | 'fall_back' | null;
  dayHours: number;
}

export function SmartSuggestionsModal({
  properties,
  initialPropertyId,
  initialDate,
  onClose,
  onPickSuggestion,
}: SmartSuggestionsModalProps) {
  const [propertyId, setPropertyId] = useState(initialPropertyId ?? properties[0]?.id ?? '');
  const [date, setDate] = useState(initialDate);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<SuggestionsResponse | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [showMobileMap, setShowMobileMap] = useState(false);

  const loadSuggestions = useCallback(async (propId: string, localDate: string) => {
    if (!propId || !localDate) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<SuggestionsResponse>(
        `/api/suggestions?propertyId=${encodeURIComponent(propId)}&date=${encodeURIComponent(localDate)}`,
      );
      setData(res);
      setSelectedIdx(0);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Could not load smart suggestions.',
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSuggestions(propertyId, date);
  }, [loadSuggestions, propertyId, date]);

  const activeSuggestion = data?.suggestions[selectedIdx] ?? data?.suggestions[0] ?? null;
  const today = todayLondonDate();
  const tomorrow = shiftLocalDate(today, 1);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F382B]/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-suggest-title"
    >
      <div className="w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl bg-white border border-[#DCEAE3] shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-[#DCEAE3] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#1ED788]/25 text-[#0F382B]">
              <Sparkles className="w-4 h-4 text-[#0D9B5E]" />
            </span>
            <div>
              <h2 id="smart-suggest-title" className="text-base font-bold text-[#0F382B]">
                Smart Viewing Suggestions
              </h2>
              <p className="text-xs text-[#0F382B]/65">
                Top 3 options ranked by working hours, 30m slot fit &amp; travel gap
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close smart suggestions"
            className="rounded-lg p-1.5 text-[#0F382B]/65 hover:bg-[#F4FAF7] hover:text-[#0F382B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Property + Date Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-7">
              <label
                htmlFor="suggest-property"
                className="block text-xs font-semibold text-[#0F382B] mb-1"
              >
                Property
              </label>
              <select
                id="suggest-property"
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2.5 text-sm text-[#0F382B]"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.postcode})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-5">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="suggest-date" className="text-xs font-semibold text-[#0F382B]">
                  Day (UK)
                </label>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDate(today)}
                    className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                      date === today ? 'bg-[#0F382B] text-white' : 'bg-[#F4FAF7] text-[#0F382B]'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setDate(tomorrow)}
                    className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                      date === tomorrow ? 'bg-[#0F382B] text-white' : 'bg-[#F4FAF7] text-[#0F382B]'
                    }`}
                  >
                    Tomorrow
                  </button>
                </div>
              </div>
              <input
                id="suggest-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2 text-sm text-[#0F382B]"
              />
            </div>
          </div>

          {data?.dstTransition && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs text-indigo-900 font-medium">
              {data.dstTransition === 'spring_forward'
                ? `UK Spring Forward day (${data.dayHours}h) — slots computed accurately in BST.`
                : `UK Fall Back day (${data.dayHours}h) — slots computed accurately in GMT.`}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="h-32 rounded-xl bg-[#F4FAF7] animate-pulse" />
              <div className="h-32 rounded-xl bg-[#F4FAF7] animate-pulse" />
              <div className="h-32 rounded-xl bg-[#F4FAF7] animate-pulse" />
            </div>
          ) : !data || data.suggestions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCEAE3] p-6 text-center text-xs text-[#0F382B]/70">
              No valid 30-minute slots fit working hours and travel buffers on this day. Try another
              date.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top 3 Ranked Option Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {data.suggestions.map((s, idx) => {
                  const isSelected = idx === selectedIdx;
                  return (
                    <div
                      key={`${s.agentId}-${s.startsAt}`}
                      onClick={() => setSelectedIdx(idx)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedIdx(idx);
                        }
                      }}
                      className={`rounded-2xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                        isSelected
                          ? 'border-[#0F382B] bg-[#F4FAF7] ring-2 ring-[#1ED788]/50'
                          : 'border-[#DCEAE3] bg-white hover:border-[#0D9B5E]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              idx === 0
                                ? 'bg-[#1ED788] text-[#0F382B]'
                                : 'bg-[#0F382B]/10 text-[#0F382B]'
                            }`}
                          >
                            {idx === 0 ? '#1 Best Fit' : `#${idx + 1} Option`}
                          </span>
                          <span className="text-[11px] font-semibold text-[#0D9B5E]">
                            Score {s.score}
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-center gap-1.5 text-base font-bold text-[#0F382B]">
                          <Clock className="w-4 h-4 text-[#0D9B5E]" />
                          {s.localStartTime} – {s.localEndTime}
                          <span className="text-xs font-medium text-[#0F382B]/60">
                            {s.offsetName}
                          </span>
                        </div>

                        <p className="mt-1 text-xs font-semibold text-[#0F382B] flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-[#0D9B5E]" />
                          {s.agentName}
                        </p>

                        <p className="mt-2 text-[11px] text-[#0F382B]/75 leading-relaxed">
                          {s.reason}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPickSuggestion(s, propertyId);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F382B] hover:bg-[#164B3A] text-white font-semibold text-xs py-2 px-3 transition-colors cursor-pointer"
                      >
                        Book This Slot <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Selected Route Strip + MapLibre Preview */}
              {activeSuggestion && (
                <div className="rounded-2xl border border-[#DCEAE3] bg-[#F4FAF7]/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#0F382B]">
                      <MapPin className="w-3.5 h-3.5 text-[#0D9B5E]" />
                      {activeSuggestion.prevStop && (
                        <>
                          <span className="rounded-md bg-white border border-[#DCEAE3] px-2 py-0.5">
                            {activeSuggestion.prevStop.propertyTitle}
                          </span>
                          <span className="text-[11px] text-[#0D9B5E] font-bold">
                            → {activeSuggestion.travelBeforeMinutes}m travel
                            {activeSuggestion.distanceBeforeKm !== null
                              ? ` (${activeSuggestion.distanceBeforeKm} km)`
                              : ''}{' '}
                            →
                          </span>
                        </>
                      )}
                      <span className="rounded-md bg-[#0F382B] text-[#1ED788] font-bold px-2 py-0.5">
                        {activeSuggestion.targetStop.propertyTitle} (
                        {activeSuggestion.localStartTime})
                      </span>
                      {activeSuggestion.nextStop && (
                        <>
                          <span className="text-[11px] text-[#0D9B5E] font-bold">
                            → {activeSuggestion.travelAfterMinutes}m buffer
                            {activeSuggestion.distanceAfterKm !== null
                              ? ` (${activeSuggestion.distanceAfterKm} km)`
                              : ''}{' '}
                            →
                          </span>
                          <span className="rounded-md bg-white border border-[#DCEAE3] px-2 py-0.5">
                            {activeSuggestion.nextStop.propertyTitle}
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowMobileMap((v) => !v)}
                      className="md:hidden inline-flex items-center gap-1 rounded-lg bg-white border border-[#DCEAE3] px-2.5 py-1 text-xs font-semibold text-[#0F382B] cursor-pointer"
                    >
                      <MapIcon className="w-3.5 h-3.5 text-[#0D9B5E]" />
                      {showMobileMap ? 'Hide Map' : 'Show Route Map'}
                    </button>
                  </div>

                  <div className={showMobileMap ? 'block' : 'hidden md:block'}>
                    <RoutePreviewMap suggestion={activeSuggestion} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

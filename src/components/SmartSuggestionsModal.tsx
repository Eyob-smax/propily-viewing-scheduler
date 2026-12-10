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
      <div className="h-64 lg:h-full lg:min-h-[360px] w-full rounded-2xl border border-[#D6EDE3] bg-[#EFFAF4] animate-pulse" />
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#103F35]/40 backdrop-blur-[2px] p-0 sm:p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-suggest-title"
      onClick={onClose}
    >
      <div
        data-tour="smart-suggest-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-5xl rounded-t-3xl sm:rounded-3xl bg-white border border-[#D6EDE3] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden animate-pop-in"
      >
        {/* Top Studio Header */}
        <div className="shrink-0 bg-white border-b border-[#E7F3ED] px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#103F35] text-[#16C784] shadow-xs">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h2 id="smart-suggest-title" className="text-base font-bold text-[#103F35]">
                Smart Route Suggestions
              </h2>
              <p className="text-xs text-[#4A625B]">
                Top 3 options ranked by agent working hours, 30-min fit &amp; London travel gap
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close smart suggestions"
            className="h-8 w-8 inline-flex items-center justify-center rounded-xl text-[#4A625B] hover:bg-[#EFFAF4] hover:text-[#103F35] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selector Bar */}
        <div className="shrink-0 bg-[#FAFDFA] border-b border-[#E7F3ED] px-6 py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-7">
            <label
              htmlFor="suggest-property"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#4A625B] mb-1"
            >
              Property
            </label>
            <select
              id="suggest-property"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              className="w-full rounded-xl border border-[#D6EDE3] bg-white px-3 py-2 text-sm font-medium text-[#103F35] outline-none focus:border-[#103F35]"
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
              <label
                htmlFor="suggest-date"
                className="text-[11px] font-semibold uppercase tracking-wider text-[#4A625B]"
              >
                Day (UK)
              </label>
              <div className="flex items-center gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDate(today)}
                  className={`rounded-md px-2 py-0.5 font-semibold transition-colors cursor-pointer ${
                    date === today
                      ? 'bg-[#103F35] text-white'
                      : 'bg-white border border-[#D6EDE3] text-[#103F35] hover:border-[#16C784]'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDate(tomorrow)}
                  className={`rounded-md px-2 py-0.5 font-semibold transition-colors cursor-pointer ${
                    date === tomorrow
                      ? 'bg-[#103F35] text-white'
                      : 'bg-white border border-[#D6EDE3] text-[#103F35] hover:border-[#16C784]'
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
              className="w-full rounded-xl border border-[#D6EDE3] bg-white px-3 py-2 text-sm font-mono-tabular text-[#103F35] outline-none focus:border-[#103F35]"
            />
          </div>
        </div>

        {/* Main Split Studio Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {data?.dstTransition && (
            <div className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs text-indigo-900 font-medium">
              {data.dstTransition === 'spring_forward'
                ? `UK Spring Forward day (${data.dayHours}h) — slots computed accurately in BST.`
                : `UK Fall Back day (${data.dayHours}h) — slots computed accurately in GMT.`}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 space-y-3">
                <div className="h-32 rounded-2xl bg-[#EFFAF4] animate-pulse" />
                <div className="h-32 rounded-2xl bg-[#EFFAF4] animate-pulse" />
                <div className="h-32 rounded-2xl bg-[#EFFAF4] animate-pulse" />
              </div>
              <div className="lg:col-span-7 h-80 lg:h-full rounded-2xl bg-[#EFFAF4] animate-pulse" />
            </div>
          ) : !data || data.suggestions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D6EDE3] bg-[#EFFAF4]/50 p-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#103F35]">
                No open travel-safe slots on {date}
              </p>
              <p className="text-xs text-[#4A625B]">
                All agents are either outside working hours or booked without sufficient London
                travel buffer. Try another day.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left Column: Ranked Option Cards */}
              <div className="lg:col-span-5 space-y-3">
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
                      className={`rounded-2xl border p-4 transition-all cursor-pointer space-y-2.5 ${
                        isSelected
                          ? 'border-[#103F35] bg-[#EFFAF4] ring-2 ring-[#16C784]/40 shadow-xs'
                          : 'border-[#E7F3ED] bg-white hover:border-[#16C784]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            idx === 0
                              ? 'bg-[#16C784] text-[#103F35]'
                              : 'bg-[#103F35]/8 text-[#103F35]'
                          }`}
                        >
                          {idx === 0 ? '#1 Best Fit' : `#${idx + 1} Option`}
                        </span>
                        <span className="font-mono-tabular text-[11px] font-semibold text-[#0EA56B]">
                          Score {s.score}/100
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-mono-tabular text-base font-bold text-[#103F35]">
                          <Clock className="w-4 h-4 text-[#0EA56B]" />
                          {s.localStartTime} – {s.localEndTime}
                          <span className="text-[11px] font-medium text-[#4A625B]">
                            {s.offsetName}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-[#103F35] inline-flex items-center gap-1 truncate">
                          <UserCheck className="w-3.5 h-3.5 text-[#0EA56B] shrink-0" />
                          {s.agentName}
                        </span>
                      </div>

                      <p className="text-[11.5px] text-[#4A625B] leading-relaxed">{s.reason}</p>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPickSuggestion(s, propertyId);
                        }}
                        className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold text-xs py-2 px-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#103F35] hover:bg-[#0B2E27] text-white'
                            : 'bg-[#EFFAF4] hover:bg-[#103F35] text-[#103F35] hover:text-white border border-[#D6EDE3]'
                        }`}
                      >
                        Book This Slot <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Right Column: Live Interactive Route Map + Leg Strip */}
              {activeSuggestion && (
                <div className="lg:col-span-7 flex flex-col gap-3">
                  {/* Route Breadcrumb Strip */}
                  <div className="rounded-2xl border border-[#E7F3ED] bg-[#FAFDFA] p-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#103F35]">
                      <MapPin className="w-3.5 h-3.5 text-[#0EA56B] shrink-0" />
                      {activeSuggestion.prevStop && (
                        <>
                          <span className="rounded-lg bg-white border border-[#D6EDE3] px-2 py-0.5 text-[11px]">
                            {activeSuggestion.prevStop.propertyTitle}
                          </span>
                          <span className="font-mono-tabular text-[10px] font-bold text-[#0EA56B]">
                            → {activeSuggestion.travelBeforeMinutes}m
                            {activeSuggestion.distanceBeforeKm !== null
                              ? ` (${activeSuggestion.distanceBeforeKm}km)`
                              : ''}{' '}
                            →
                          </span>
                        </>
                      )}
                      <span className="rounded-lg bg-[#103F35] text-[#9BE9CA] font-bold px-2.5 py-0.5 text-[11px]">
                        {activeSuggestion.targetStop.propertyTitle} (
                        {activeSuggestion.localStartTime})
                      </span>
                      {activeSuggestion.nextStop && (
                        <>
                          <span className="font-mono-tabular text-[10px] font-bold text-[#0EA56B]">
                            → {activeSuggestion.travelAfterMinutes}m
                            {activeSuggestion.distanceAfterKm !== null
                              ? ` (${activeSuggestion.distanceAfterKm}km)`
                              : ''}{' '}
                            →
                          </span>
                          <span className="rounded-lg bg-white border border-[#D6EDE3] px-2 py-0.5 text-[11px]">
                            {activeSuggestion.nextStop.propertyTitle}
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowMobileMap((v) => !v)}
                      className="lg:hidden inline-flex items-center gap-1 rounded-lg bg-white border border-[#D6EDE3] px-2.5 py-1 text-xs font-semibold text-[#103F35] cursor-pointer"
                    >
                      <MapIcon className="w-3.5 h-3.5 text-[#0EA56B]" />
                      {showMobileMap ? 'Hide Map' : 'Route Map'}
                    </button>
                  </div>

                  <div className={`flex-1 ${showMobileMap ? 'block' : 'hidden lg:block'}`}>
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

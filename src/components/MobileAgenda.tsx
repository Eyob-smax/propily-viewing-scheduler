'use client';

import { useMemo } from 'react';
import {
  AlertTriangle,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Radio,
  Sparkles,
  User,
} from 'lucide-react';
import { formatHumanDate, timeStringToMinutes, type WeekDayInfo } from '@/lib/calendar-dates';
import type { ViewingDto } from '@/lib/client-api';
import { estimateTravelMinutes, haversineKm } from '@/lib/geo';

interface MobileAgendaProps {
  selectedDate: string;
  weekDays: WeekDayInfo[];
  viewings: ViewingDto[];
  canEdit: boolean;
  highlightedViewingIds: Set<string>;
  onSelectDate: (date: string) => void;
  onSelectViewing: (viewing: ViewingDto) => void;
  onQuickBook: (date: string) => void;
  onQuickSuggest: (date: string) => void;
}

const STATUS_BADGE: Record<ViewingDto['status'], string> = {
  confirmed: 'bg-[#EFFAF4] text-[#0EA56B] border-[#BFEAD5]',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  cancelled: 'bg-slate-100 text-slate-500 border-slate-200 line-through',
};

export function MobileAgenda({
  selectedDate,
  weekDays,
  viewings,
  canEdit,
  highlightedViewingIds,
  onSelectDate,
  onSelectViewing,
  onQuickBook,
  onQuickSuggest,
}: MobileAgendaProps) {
  const countsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of viewings) {
      if (v.status === 'cancelled') continue;
      map.set(v.localDate, (map.get(v.localDate) ?? 0) + 1);
    }
    return map;
  }, [viewings]);

  const selectedDay = useMemo(
    () => weekDays.find((d) => d.date === selectedDate),
    [weekDays, selectedDate],
  );

  const dayViewings = useMemo(
    () =>
      viewings
        .filter((v) => v.localDate === selectedDate)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [viewings, selectedDate],
  );

  const nextUpViewing = useMemo(
    () => dayViewings.find((v) => v.status !== 'cancelled') ?? null,
    [dayViewings],
  );

  return (
    <div
      data-tour="mobile-agenda"
      className="md:hidden flex-1 overflow-y-auto px-3.5 pt-3 pb-24 space-y-4 bg-[#EFFAF4]/60"
    >
      {/* Thumb-friendly 7-Day Calendar Strip */}
      <div className="grid grid-cols-7 gap-1 rounded-2xl bg-white border border-[#D6EDE3] p-1.5 shadow-xs">
        {weekDays.map((day) => {
          const isSelected = day.date === selectedDate;
          const count = countsByDate.get(day.date) ?? 0;
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onSelectDate(day.date)}
              className={`flex flex-col items-center justify-center rounded-xl py-2 px-1 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#103F35] text-white shadow-xs'
                  : day.isToday
                    ? 'bg-[#EFFAF4] text-[#103F35] ring-1 ring-[#16C784]'
                    : 'text-[#103F35] hover:bg-[#EFFAF4]'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase opacity-75">
                {day.weekdayShort}
              </span>
              <span className="text-sm font-bold mt-0.5 tabular-nums">{day.dayNumber}</span>
              <span
                className={`mt-1 h-1.5 w-1.5 rounded-full ${
                  count > 0 ? (isSelected ? 'bg-[#16C784]' : 'bg-[#0EA56B]') : 'bg-transparent'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Day Header & DST Notice */}
      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-bold text-[#103F35]">{formatHumanDate(selectedDate)}</h2>
        <span className="font-mono-tabular text-[11px] font-semibold text-[#4A625B]">
          {dayViewings.length} {dayViewings.length === 1 ? 'viewing' : 'viewings'}
        </span>
      </div>

      {selectedDay?.dstTransition && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-900 font-medium">
          {selectedDay.dstTransition === 'spring_forward'
            ? 'UK clocks spring forward today (GMT → BST, 23h). All slots remain accurate.'
            : 'UK clocks fall back today (BST → GMT, 25h). All slots remain accurate.'}
        </div>
      )}

      {/* Next-Up Field Agent Hero Card */}
      {nextUpViewing && (
        <div
          onClick={() => onSelectViewing(nextUpViewing)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectViewing(nextUpViewing);
            }
          }}
          className={`rounded-2xl bg-[#103F35] text-white p-4 shadow-lg space-y-3 active:scale-[0.99] transition-transform cursor-pointer ${
            highlightedViewingIds.has(nextUpViewing.id) ? 'animate-sse-glow' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16C784]/20 border border-[#16C784]/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9BE9CA]">
              Next Viewing
            </span>
            <span className="font-mono-tabular text-xs font-bold text-[#16C784]">
              {nextUpViewing.localStartTime} – {nextUpViewing.localEndTime}{' '}
              {nextUpViewing.offsetName}
            </span>
          </div>

          <div>
            <h3 className="text-base font-bold leading-snug">{nextUpViewing.propertyTitle}</h3>
            <p className="text-xs text-white/75 flex items-center gap-1.5 mt-1">
              <MapPin className="w-3.5 h-3.5 text-[#16C784] shrink-0" />
              {nextUpViewing.propertyAddress}, {nextUpViewing.propertyPostcode}
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1">
            {nextUpViewing.applicantPhone && (
              <a
                href={`tel:${nextUpViewing.applicantPhone}`}
                onClick={(e) => e.stopPropagation()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16C784] text-[#103F35] font-bold text-xs py-2.5 px-3"
              >
                <Phone className="w-3.5 h-3.5" />
                Call {nextUpViewing.applicantName.split(' ')[0]}
              </a>
            )}
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${nextUpViewing.propertyLat},${nextUpViewing.propertyLng}`}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 text-white font-semibold text-xs py-2.5 px-3"
            >
              <Navigation className="w-3.5 h-3.5 text-[#9BE9CA]" />
              Directions
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>
          </div>
        </div>
      )}

      {/* Full Day Chronological Timeline with Travel Connectors */}
      {dayViewings.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-[#D6EDE3] p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#103F35]">No viewings scheduled</p>
          <p className="text-xs text-[#4A625B]">
            Run Smart Suggest to find the best route-aware 30-minute slot.
          </p>
          {canEdit && (
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onQuickSuggest(selectedDate)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#16C784] text-[#103F35] font-bold text-xs px-3.5 py-2.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" /> Smart Suggest
              </button>
              <button
                type="button"
                onClick={() => onQuickBook(selectedDate)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#103F35] text-white font-semibold text-xs px-3.5 py-2.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Book
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {dayViewings.map((v, idx) => {
            const prev = idx > 0 ? dayViewings[idx - 1] : null;
            const showLeg =
              prev &&
              prev.status !== 'cancelled' &&
              v.status !== 'cancelled' &&
              prev.agentId === v.agentId;

            let legKm = 0;
            let legTravel = 0;
            let legTight = false;
            if (showLeg && prev) {
              legKm = Number(
                haversineKm(
                  { lat: prev.propertyLat, lng: prev.propertyLng, propertyId: prev.propertyId },
                  { lat: v.propertyLat, lng: v.propertyLng, propertyId: v.propertyId },
                ).toFixed(1),
              );
              legTravel = estimateTravelMinutes(
                { lat: prev.propertyLat, lng: prev.propertyLng, propertyId: prev.propertyId },
                { lat: v.propertyLat, lng: v.propertyLng, propertyId: v.propertyId },
              );
              const gapMins =
                timeStringToMinutes(v.localStartTime) - timeStringToMinutes(prev.localEndTime);
              legTight = gapMins < legTravel;
            }

            const isFlash = highlightedViewingIds.has(v.id);

            return (
              <div key={v.id} className="space-y-2">
                {showLeg && (
                  <div
                    className={`mx-4 flex items-center justify-between rounded-xl px-3 py-1.5 text-[11px] font-medium ${
                      legTight
                        ? 'bg-amber-50 border border-amber-200 text-amber-800'
                        : 'bg-white/80 border border-[#E7F3ED] text-[#4A625B]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {legTight ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      ) : (
                        <Navigation className="w-3 h-3 text-[#0EA56B]" />
                      )}
                      {legKm === 0 ? 'Same property' : `~${legTravel} min travel · ${legKm} km`}
                    </span>
                    {legTight && <span className="text-[10px] font-bold">Tight gap</span>}
                  </div>
                )}

                <div
                  onClick={() => onSelectViewing(v)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectViewing(v);
                    }
                  }}
                  className={`rounded-2xl bg-white border border-[#D6EDE3] p-4 shadow-xs active:scale-[0.99] transition-all cursor-pointer space-y-2.5 ${
                    isFlash ? 'animate-sse-glow border-[#16C784]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular text-xs font-bold text-[#103F35]">
                      <Clock className="w-3.5 h-3.5 text-[#0EA56B]" />
                      {v.localStartTime} – {v.localEndTime}{' '}
                      <span className="text-[#4A625B] font-medium">{v.offsetName}</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isFlash && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#16C784] text-[#103F35] px-2 py-0.5 text-[10px] font-bold">
                          <Radio className="w-2.5 h-2.5" /> Live
                        </span>
                      )}
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${STATUS_BADGE[v.status]}`}
                      >
                        {v.status}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-bold text-sm text-[#103F35]">{v.propertyTitle}</h3>
                    <p className="text-xs text-[#4A625B] flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-[#0EA56B]" />
                      {v.propertyAddress}, {v.propertyPostcode}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#E7F3ED] flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#103F35] truncate">
                      <User className="w-3.5 h-3.5 text-[#0EA56B] shrink-0" />
                      <span className="truncate">{v.applicantName}</span>
                      <span className="text-[#4A625B]/70">· {v.agentName.split(' ')[0]}</span>
                    </span>

                    {v.applicantPhone && (
                      <a
                        href={`tel:${v.applicantPhone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#EFFAF4] border border-[#D6EDE3] px-2.5 py-1 text-xs font-semibold text-[#103F35] shrink-0"
                      >
                        <Phone className="w-3 h-3 text-[#0EA56B]" />
                        Call
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

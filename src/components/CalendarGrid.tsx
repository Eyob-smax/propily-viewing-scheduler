'use client';

import { useMemo } from 'react';
import { Clock, MapPin, Plus, User } from 'lucide-react';
import {
  CALENDAR_END_HOUR,
  CALENDAR_START_HOUR,
  computeOverlappingLanes,
  timeStringToMinutes,
  type WeekDayInfo,
} from '@/lib/calendar-dates';
import type { ViewingDto } from '@/lib/client-api';

interface CalendarGridProps {
  mode: 'week' | 'day';
  selectedDate: string;
  weekDays: WeekDayInfo[];
  viewings: ViewingDto[];
  canEdit: boolean;
  onSelectDate: (date: string) => void;
  onSlotClick: (localDate: string, localStartTime: string) => void;
  onSelectViewing: (viewing: ViewingDto) => void;
}

const HOUR_HEIGHT_PX = 64;
const TOTAL_HOURS = CALENDAR_END_HOUR - CALENDAR_START_HOUR;
const START_MINUTES = CALENDAR_START_HOUR * 60;

const HOURS: number[] = Array.from({ length: TOTAL_HOURS }, (_, idx) => CALENDAR_START_HOUR + idx);

const STATUS_CARD_STYLE: Record<ViewingDto['status'], string> = {
  confirmed: 'bg-emerald-50/95 border-emerald-400 text-[#0F382B] hover:bg-emerald-100/90',
  pending: 'bg-amber-50/95 border-amber-400 text-amber-950 hover:bg-amber-100/90',
  cancelled: 'bg-slate-100/90 border-slate-300 text-slate-500 line-through hover:bg-slate-200/80',
};

const STATUS_DOT: Record<ViewingDto['status'], string> = {
  confirmed: 'bg-[#0D9B5E]',
  pending: 'bg-amber-500',
  cancelled: 'bg-slate-400',
};

export function CalendarGrid({
  mode,
  selectedDate,
  weekDays,
  viewings,
  canEdit,
  onSelectDate,
  onSlotClick,
  onSelectViewing,
}: CalendarGridProps) {
  const columns = useMemo(() => {
    if (mode === 'week') return weekDays;
    const match = weekDays.find((d) => d.date === selectedDate);
    return match ? [match] : weekDays.slice(0, 1);
  }, [mode, selectedDate, weekDays]);

  const lanedByDate = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeOverlappingLanes<ViewingDto>>>();
    for (const col of columns) {
      const dayItems = viewings.filter((v) => v.localDate === col.date);
      map.set(col.date, computeOverlappingLanes(dayItems));
    }
    return map;
  }, [columns, viewings]);

  return (
    <div className="hidden md:block rounded-2xl bg-white border border-[#DCEAE3] shadow-xs overflow-hidden">
      {/* Column Headers */}
      <div
        className="grid border-b border-[#DCEAE3] bg-[#F4FAF7]/80"
        style={{
          gridTemplateColumns: `68px repeat(${columns.length}, minmax(0, 1fr))`,
        }}
      >
        <div className="px-2 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#0F382B]/55 text-right pr-3 border-r border-[#DCEAE3]">
          UK Time
        </div>
        {columns.map((day) => {
          const isSelected = day.date === selectedDate;
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onSelectDate(day.date)}
              className={`px-3 py-2.5 text-left border-r last:border-r-0 border-[#DCEAE3] transition-colors cursor-pointer ${
                isSelected ? 'bg-[#0F382B]/[0.05]' : 'hover:bg-white/80'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#0F382B]/65">
                  {day.weekdayShort}
                </span>
                {day.dstTransition && (
                  <span className="rounded-full bg-indigo-100 text-indigo-800 px-2 py-0.5 text-[10px] font-bold">
                    {day.dstTransition === 'spring_forward' ? 'GMT→BST 23h' : 'BST→GMT 25h'}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                    day.isToday
                      ? 'bg-[#0F382B] text-[#1ED788]'
                      : isSelected
                        ? 'bg-[#1ED788]/25 text-[#0F382B]'
                        : 'text-[#0F382B]'
                  }`}
                >
                  {day.dayNumber}
                </span>
                <span className="text-xs font-medium text-[#0F382B]/65">{day.monthShort}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Time Grid Body */}
      <div
        className="grid relative overflow-y-auto max-h-[700px]"
        style={{
          gridTemplateColumns: `68px repeat(${columns.length}, minmax(0, 1fr))`,
        }}
      >
        {/* Left Time Gutter */}
        <div
          className="relative border-r border-[#DCEAE3] bg-[#F4FAF7]/40 select-none"
          style={{ height: `${TOTAL_HOURS * HOUR_HEIGHT_PX}px` }}
        >
          {HOURS.map((hour, idx) => (
            <div
              key={hour}
              className="absolute right-0 left-0 pr-2.5 text-right text-[11px] font-medium text-[#0F382B]/55"
              style={{ top: `${idx * HOUR_HEIGHT_PX - 7}px` }}
            >
              {idx > 0 ? `${String(hour).padStart(2, '0')}:00` : ''}
            </div>
          ))}
        </div>

        {/* Day Columns */}
        {columns.map((day) => {
          const positioned = lanedByDate.get(day.date) ?? [];
          return (
            <div
              key={day.date}
              className="relative border-r last:border-r-0 border-[#DCEAE3]"
              style={{ height: `${TOTAL_HOURS * HOUR_HEIGHT_PX}px` }}
            >
              {/* Hourly lines + clickable 30-min booking slots */}
              {HOURS.map((hour, idx) => {
                const slotTop = `${String(hour).padStart(2, '0')}:00`;
                const slotHalf = `${String(hour).padStart(2, '0')}:30`;
                return (
                  <div
                    key={hour}
                    className="absolute left-0 right-0 border-t border-[#DCEAE3]/80"
                    style={{
                      top: `${idx * HOUR_HEIGHT_PX}px`,
                      height: `${HOUR_HEIGHT_PX}px`,
                    }}
                  >
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => onSlotClick(day.date, slotTop)}
                          aria-label={`Book ${day.date} at ${slotTop}`}
                          className="group absolute inset-x-0 top-0 h-1/2 w-full text-left hover:bg-[#1ED788]/12 transition-colors cursor-pointer"
                        >
                          <span className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0D9B5E] px-2 pt-0.5">
                            <Plus className="w-3 h-3" /> {slotTop}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSlotClick(day.date, slotHalf)}
                          aria-label={`Book ${day.date} at ${slotHalf}`}
                          className="group absolute inset-x-0 bottom-0 h-1/2 w-full text-left border-t border-dashed border-[#DCEAE3]/50 hover:bg-[#1ED788]/12 transition-colors cursor-pointer"
                        >
                          <span className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0D9B5E] px-2 pt-0.5">
                            <Plus className="w-3 h-3" /> {slotHalf}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                );
              })}

              {/* Viewing Events */}
              {positioned.map(({ item: v, lane, totalLanes }) => {
                const startMins = timeStringToMinutes(v.localStartTime);
                const endMins = timeStringToMinutes(v.localEndTime);
                const durationMins = Math.max(30, endMins - startMins);
                const topPx = Math.max(0, ((startMins - START_MINUTES) / 60) * HOUR_HEIGHT_PX);
                const heightPx = Math.max(28, (durationMins / 60) * HOUR_HEIGHT_PX - 2);
                const widthPct = 100 / totalLanes;
                const leftPct = lane * widthPct;

                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onSelectViewing(v)}
                    style={{
                      top: `${topPx + 1}px`,
                      height: `${heightPx}px`,
                      left: `calc(${leftPct}% + 3px)`,
                      width: `calc(${widthPct}% - 6px)`,
                    }}
                    className={`absolute z-10 rounded-lg border-l-4 border px-2 py-1 text-left shadow-xs transition-all overflow-hidden cursor-pointer ${STATUS_CARD_STYLE[v.status]}`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold leading-tight">
                      <span className="inline-flex items-center gap-1 truncate">
                        <span
                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${STATUS_DOT[v.status]}`}
                        />
                        {v.localStartTime} {v.offsetName}
                      </span>
                      {mode === 'day' && (
                        <span className="uppercase tracking-wider opacity-75">{v.status}</span>
                      )}
                    </div>
                    <p className="text-xs font-semibold leading-tight truncate mt-0.5">
                      {v.propertyTitle}
                    </p>
                    {mode === 'day' ? (
                      <div className="mt-0.5 flex items-center gap-3 text-[11px] opacity-80 truncate">
                        <span className="inline-flex items-center gap-1 truncate">
                          <User className="w-3 h-3" /> {v.applicantName}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3" /> {v.propertyPostcode} · {v.agentName}
                        </span>
                      </div>
                    ) : (
                      <p className="text-[10px] opacity-75 truncate flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5 shrink-0" />
                        {v.agentName.split(' ')[0]} · {v.applicantName}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

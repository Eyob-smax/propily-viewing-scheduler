'use client';

import { useMemo } from 'react';
import { Clock, MapPin, Phone, Plus, Sparkles, User } from 'lucide-react';
import { formatHumanDate, type WeekDayInfo } from '@/lib/calendar-dates';
import type { ViewingDto } from '@/lib/client-api';

interface MobileAgendaProps {
  selectedDate: string;
  weekDays: WeekDayInfo[];
  viewings: ViewingDto[];
  canEdit: boolean;
  onSelectDate: (date: string) => void;
  onSelectViewing: (viewing: ViewingDto) => void;
  onQuickBook: (date: string) => void;
  onQuickSuggest: (date: string) => void;
}

const STATUS_BADGE: Record<ViewingDto['status'], string> = {
  confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  cancelled: 'bg-slate-100 text-slate-500 border-slate-200 line-through',
};

export function MobileAgenda({
  selectedDate,
  weekDays,
  viewings,
  canEdit,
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

  return (
    <div className="md:hidden space-y-4 pb-20">
      {/* Thumb-friendly 7-Day Selector Strip */}
      <div className="grid grid-cols-7 gap-1.5 rounded-2xl bg-white border border-[#DCEAE3] p-2 shadow-xs">
        {weekDays.map((day) => {
          const isSelected = day.date === selectedDate;
          const count = countsByDate.get(day.date) ?? 0;
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onSelectDate(day.date)}
              className={`flex flex-col items-center justify-center rounded-xl py-2 px-1 transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#0F382B] text-white'
                  : day.isToday
                    ? 'bg-[#F4FAF7] text-[#0F382B] border border-[#1ED788]'
                    : 'text-[#0F382B] hover:bg-[#F4FAF7]'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase opacity-75">
                {day.weekdayShort}
              </span>
              <span className="text-sm font-bold mt-0.5">{day.dayNumber}</span>
              <span
                className={`mt-1 h-1.5 w-1.5 rounded-full ${
                  count > 0 ? (isSelected ? 'bg-[#1ED788]' : 'bg-[#0D9B5E]') : 'bg-transparent'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Selected Day Header & DST Notice */}
      <div className="flex items-center justify-between px-1">
        <h2 className="text-base font-bold text-[#0F382B]">{formatHumanDate(selectedDate)}</h2>
        <span className="text-xs font-medium text-[#0F382B]/65">
          {dayViewings.length} {dayViewings.length === 1 ? 'viewing' : 'viewings'}
        </span>
      </div>

      {selectedDay?.dstTransition && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-900 font-medium">
          {selectedDay.dstTransition === 'spring_forward'
            ? 'UK Clocks Spring Forward today (GMT → BST, 23-hour day). All times stay accurate.'
            : 'UK Clocks Fall Back today (BST → GMT, 25-hour day). All times stay accurate.'}
        </div>
      )}

      {/* Agenda Cards */}
      {dayViewings.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-[#DCEAE3] p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0F382B]">No viewings scheduled</p>
          <p className="text-xs text-[#0F382B]/65">
            Use Smart Suggest to find the best travel-aware slot for this day.
          </p>
          {canEdit && (
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onQuickSuggest(selectedDate)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1ED788] text-[#0F382B] font-semibold text-xs px-3.5 py-2.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" /> Smart Suggest
              </button>
              <button
                type="button"
                onClick={() => onQuickBook(selectedDate)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F382B] text-white font-semibold text-xs px-3.5 py-2.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Book Viewing
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {dayViewings.map((v) => (
            <div
              key={v.id}
              onClick={() => onSelectViewing(v)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectViewing(v);
                }
              }}
              className="rounded-2xl bg-white border border-[#DCEAE3] p-4 shadow-xs active:scale-[0.99] transition-transform cursor-pointer space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F382B]">
                  <Clock className="w-4 h-4 text-[#0D9B5E]" />
                  {v.localStartTime} – {v.localEndTime}
                  <span className="text-xs font-semibold text-[#0F382B]/60">{v.offsetName}</span>
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${STATUS_BADGE[v.status]}`}
                >
                  {v.status}
                </span>
              </div>

              <div>
                <h3 className="font-bold text-sm text-[#0F382B]">{v.propertyTitle}</h3>
                <p className="text-xs text-[#0F382B]/70 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-[#0D9B5E]" />
                  {v.propertyAddress}, {v.propertyPostcode}
                </p>
              </div>

              <div className="pt-2 border-t border-[#DCEAE3]/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0F382B]">
                  <User className="w-3.5 h-3.5 text-[#0D9B5E]" />
                  {v.applicantName}
                  <span className="text-[#0F382B]/55">· {v.agentName.split(' ')[0]}</span>
                </span>

                {v.applicantPhone && (
                  <a
                    href={`tel:${v.applicantPhone}`}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#F4FAF7] border border-[#DCEAE3] px-2.5 py-1 text-xs font-semibold text-[#0F382B]"
                  >
                    <Phone className="w-3 h-3 text-[#0D9B5E]" />
                    Call
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

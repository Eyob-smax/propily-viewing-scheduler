'use client';

import { useEffect, useMemo, useState } from 'react';
import { GripVertical, MapPin, Plus, Radio, User } from 'lucide-react';
import {
  CALENDAR_END_HOUR,
  CALENDAR_START_HOUR,
  computeOverlappingLanes,
  getLondonNowInfo,
  timeStringToMinutes,
  type WeekDayInfo,
} from '@/lib/calendar-dates';
import type { ViewingDto } from '@/lib/client-api';

interface CalendarGridProps {
  mode: 'week' | 'day';
  selectedDate: string;
  agencyTimezone: string;
  weekDays: WeekDayInfo[];
  viewings: ViewingDto[];
  canEdit: boolean;
  selectedViewingId?: string;
  highlightedViewingIds: Set<string>;
  movingViewingId: string | null;
  onSelectDate: (date: string) => void;
  onSlotClick: (localDate: string, localStartTime: string) => void;
  onSelectViewing: (viewing: ViewingDto) => void;
  onMoveViewing: (viewingId: string, localDate: string, localStartTime: string) => void;
}

const HOUR_HEIGHT_PX = 68;
const TOTAL_HOURS = CALENDAR_END_HOUR - CALENDAR_START_HOUR;
const START_MINUTES = CALENDAR_START_HOUR * 60;
const END_MINUTES = CALENDAR_END_HOUR * 60;

const HOURS: number[] = Array.from({ length: TOTAL_HOURS }, (_, idx) => CALENDAR_START_HOUR + idx);

const CARD_TONE: Record<
  ViewingDto['status'],
  { surface: string; bar: string; timeText: string; badge: string }
> = {
  confirmed: {
    surface:
      'bg-[#EFFAF4]/95 border-[#BFEAD5] text-[#103F35] hover:bg-[#E2F7EC] hover:border-[#16C784]',
    bar: 'bg-[#16C784]',
    timeText: 'text-[#0EA56B]',
    badge: 'bg-[#16C784]/15 text-[#0EA56B]',
  },
  pending: {
    surface:
      'bg-amber-50/95 border-amber-200 text-amber-950 hover:bg-amber-100/80 hover:border-amber-400',
    bar: 'bg-amber-500',
    timeText: 'text-amber-700',
    badge: 'bg-amber-100 text-amber-800',
  },
  cancelled: {
    surface: 'bg-slate-50/90 border-slate-200 text-slate-400 line-through hover:bg-slate-100/90',
    bar: 'bg-slate-300',
    timeText: 'text-slate-400',
    badge: 'bg-slate-100 text-slate-500',
  },
};

export function CalendarGrid({
  mode,
  selectedDate,
  agencyTimezone,
  weekDays,
  viewings,
  canEdit,
  selectedViewingId,
  highlightedViewingIds,
  movingViewingId,
  onSelectDate,
  onSlotClick,
  onSelectViewing,
  onMoveViewing,
}: CalendarGridProps) {
  const [nowInfo, setNowInfo] = useState(() => getLondonNowInfo(agencyTimezone));
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ date: string; time: string } | null>(null);

  useEffect(() => {
    setNowInfo(getLondonNowInfo(agencyTimezone));
    const timer = setInterval(() => {
      setNowInfo(getLondonNowInfo(agencyTimezone));
    }, 60_000);
    return () => clearInterval(timer);
  }, [agencyTimezone]);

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

  const showNowLine =
    nowInfo.minutesSinceMidnight >= START_MINUTES && nowInfo.minutesSinceMidnight <= END_MINUTES;
  const nowTopPx = ((nowInfo.minutesSinceMidnight - START_MINUTES) / 60) * HOUR_HEIGHT_PX;
  const todayVisible = columns.some((c) => c.date === nowInfo.date);

  function handleDragStart(e: React.DragEvent<HTMLButtonElement>, viewing: ViewingDto) {
    if (!canEdit || viewing.status === 'cancelled') return;
    e.dataTransfer.setData('text/plain', viewing.id);
    e.dataTransfer.effectAllowed = 'move';
    setDraggingId(viewing.id);
  }

  function handleDragEnd() {
    setDraggingId(null);
    setDropTarget(null);
  }

  function handleSlotDragOver(e: React.DragEvent<HTMLButtonElement>, date: string, time: string) {
    if (!canEdit || !draggingId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTarget?.date !== date || dropTarget?.time !== time) {
      setDropTarget({ date, time });
    }
  }

  function handleSlotDrop(e: React.DragEvent<HTMLButtonElement>, date: string, time: string) {
    if (!canEdit) return;
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDropTarget(null);
    if (!id) return;

    const current = viewings.find((v) => v.id === id);
    if (current && current.localDate === date && current.localStartTime === time) {
      return;
    }
    onMoveViewing(id, date, time);
  }

  return (
    <div className="hidden md:flex flex-col flex-1 min-w-0 h-full bg-white overflow-hidden select-none">
      {/* Sticky Day Column Headers */}
      <div
        className="grid shrink-0 border-b border-[#D6EDE3] bg-[#FAFDFA]"
        style={{
          gridTemplateColumns: `64px repeat(${columns.length}, minmax(0, 1fr))`,
        }}
      >
        <div className="px-2 py-3 text-right pr-3 border-r border-[#E7F3ED] flex flex-col justify-end">
          <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[#4A625B]/70">
            {nowInfo.offsetName}
          </span>
        </div>

        {columns.map((day) => {
          const isSelected = day.date === selectedDate;
          const dayCount = viewings.filter(
            (v) => v.localDate === day.date && v.status !== 'cancelled',
          ).length;

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onSelectDate(day.date)}
              className={`px-3 py-2.5 text-left border-r last:border-r-0 border-[#E7F3ED] transition-colors cursor-pointer ${
                isSelected ? 'bg-[#EFFAF4]/90' : 'hover:bg-[#EFFAF4]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`text-[11px] font-semibold uppercase tracking-[0.06em] ${
                    day.isToday ? 'text-[#0EA56B]' : 'text-[#4A625B]'
                  }`}
                >
                  {day.weekdayShort}
                </span>
                {day.dstTransition ? (
                  <span className="rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold">
                    {day.dstTransition === 'spring_forward' ? 'GMT→BST' : 'BST→GMT'}
                  </span>
                ) : dayCount > 0 ? (
                  <span className="font-mono-tabular text-[10px] font-medium text-[#4A625B]/70">
                    {dayCount}
                  </span>
                ) : null}
              </div>

              <div className="mt-1 flex items-baseline gap-1.5">
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold tabular-nums transition-colors ${
                    day.isToday
                      ? 'bg-[#103F35] text-[#16C784] shadow-xs'
                      : isSelected
                        ? 'bg-[#16C784]/20 text-[#103F35]'
                        : 'text-[#103F35]'
                  }`}
                >
                  {day.dayNumber}
                </span>
                <span className="text-xs font-medium text-[#4A625B]/75">{day.monthShort}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Drag Hint Banner while actively dragging */}
      {draggingId && (
        <div className="shrink-0 bg-[#103F35] text-[#9BE9CA] px-4 py-1.5 text-[11px] font-medium flex items-center justify-center gap-2 animate-fade-in">
          <GripVertical className="w-3.5 h-3.5 text-[#16C784]" />
          Drop onto any 30-minute slot to reschedule (checked atomically against double bookings)
        </div>
      )}

      {/* Scrollable Full-Height Time Grid */}
      <div
        className="flex-1 overflow-y-auto grid relative"
        style={{
          gridTemplateColumns: `64px repeat(${columns.length}, minmax(0, 1fr))`,
        }}
      >
        {/* Left Time Gutter */}
        <div
          className="relative border-r border-[#E7F3ED] bg-[#FAFDFA]/70"
          style={{ height: `${TOTAL_HOURS * HOUR_HEIGHT_PX}px` }}
        >
          {HOURS.map((hour, idx) => (
            <div
              key={hour}
              className="absolute right-0 left-0 pr-2.5 text-right font-mono-tabular text-[11px] font-medium text-[#4A625B]/70"
              style={{ top: `${idx * HOUR_HEIGHT_PX - 7}px` }}
            >
              {idx > 0 ? `${String(hour).padStart(2, '0')}:00` : ''}
            </div>
          ))}

          {/* Current UK Time Pill on Gutter */}
          {showNowLine && todayVisible && (
            <div
              className="absolute right-1.5 z-20 -translate-y-1/2 rounded-md bg-[#16C784] text-[#103F35] px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold shadow-xs"
              style={{ top: `${nowTopPx}px` }}
            >
              {nowInfo.timeLabel}
            </div>
          )}
        </div>

        {/* Day Columns */}
        {columns.map((day) => {
          const positioned = lanedByDate.get(day.date) ?? [];
          const isTodayCol = day.date === nowInfo.date;

          return (
            <div
              key={day.date}
              className={`relative border-r last:border-r-0 border-[#E7F3ED] ${
                isTodayCol ? 'bg-[#EFFAF4]/25' : ''
              }`}
              style={{ height: `${TOTAL_HOURS * HOUR_HEIGHT_PX}px` }}
            >
              {/* Hourly Lines + Click/Drop 30-Min Targets */}
              {HOURS.map((hour, idx) => {
                const slotTop = `${String(hour).padStart(2, '0')}:00`;
                const slotHalf = `${String(hour).padStart(2, '0')}:30`;
                const isTopDrop = dropTarget?.date === day.date && dropTarget?.time === slotTop;
                const isHalfDrop = dropTarget?.date === day.date && dropTarget?.time === slotHalf;

                return (
                  <div
                    key={hour}
                    className="absolute left-0 right-0 border-t border-[#E7F3ED]"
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
                          onDragOver={(e) => handleSlotDragOver(e, day.date, slotTop)}
                          onDragLeave={() => {
                            if (isTopDrop) setDropTarget(null);
                          }}
                          onDrop={(e) => handleSlotDrop(e, day.date, slotTop)}
                          aria-label={`Book ${day.date} at ${slotTop}`}
                          className={`group absolute inset-x-0 top-0 h-1/2 w-full text-left transition-colors cursor-pointer ${
                            isTopDrop
                              ? 'bg-[#16C784]/22 ring-1 ring-inset ring-[#16C784] z-10'
                              : 'hover:bg-[#16C784]/[0.08]'
                          }`}
                        >
                          <span
                            className={`inline-flex items-center gap-0.5 font-mono-tabular text-[10px] font-semibold px-2 pt-0.5 transition-opacity ${
                              isTopDrop
                                ? 'opacity-100 text-[#103F35]'
                                : 'opacity-0 group-hover:opacity-100 text-[#0EA56B]'
                            }`}
                          >
                            {isTopDrop ? (
                              `Move to ${slotTop}`
                            ) : (
                              <>
                                <Plus className="w-2.5 h-2.5" /> {slotTop}
                              </>
                            )}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSlotClick(day.date, slotHalf)}
                          onDragOver={(e) => handleSlotDragOver(e, day.date, slotHalf)}
                          onDragLeave={() => {
                            if (isHalfDrop) setDropTarget(null);
                          }}
                          onDrop={(e) => handleSlotDrop(e, day.date, slotHalf)}
                          aria-label={`Book ${day.date} at ${slotHalf}`}
                          className={`group absolute inset-x-0 bottom-0 h-1/2 w-full text-left border-t border-dashed border-[#E7F3ED]/80 transition-colors cursor-pointer ${
                            isHalfDrop
                              ? 'bg-[#16C784]/22 ring-1 ring-inset ring-[#16C784] z-10'
                              : 'hover:bg-[#16C784]/[0.08]'
                          }`}
                        >
                          <span
                            className={`inline-flex items-center gap-0.5 font-mono-tabular text-[10px] font-semibold px-2 pt-0.5 transition-opacity ${
                              isHalfDrop
                                ? 'opacity-100 text-[#103F35]'
                                : 'opacity-0 group-hover:opacity-100 text-[#0EA56B]'
                            }`}
                          >
                            {isHalfDrop ? (
                              `Move to ${slotHalf}`
                            ) : (
                              <>
                                <Plus className="w-2.5 h-2.5" /> {slotHalf}
                              </>
                            )}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                );
              })}

              {/* Live Current-Time Line on Today's Column */}
              {showNowLine && isTodayCol && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                  style={{ top: `${nowTopPx}px` }}
                >
                  <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-[#16C784] ring-4 ring-[#16C784]/25" />
                  <span className="flex-1 h-[2px] bg-[#16C784]" />
                </div>
              )}

              {/* Viewing Event Cards */}
              {positioned.map(({ item: v, lane, totalLanes }) => {
                const startMins = timeStringToMinutes(v.localStartTime);
                const endMins = timeStringToMinutes(v.localEndTime);
                const durationMins = Math.max(30, endMins - startMins);
                const topPx = Math.max(0, ((startMins - START_MINUTES) / 60) * HOUR_HEIGHT_PX);
                const heightPx = Math.max(32, (durationMins / 60) * HOUR_HEIGHT_PX - 3);
                const widthPct = 100 / totalLanes;
                const leftPct = lane * widthPct;

                const tone = CARD_TONE[v.status];
                const isSelected = v.id === selectedViewingId;
                const isLiveFlash = highlightedViewingIds.has(v.id);
                const isDragging = draggingId === v.id;
                const isMoving = movingViewingId === v.id;
                const draggable = canEdit && v.status !== 'cancelled';

                return (
                  <button
                    key={v.id}
                    type="button"
                    draggable={draggable}
                    onDragStart={(e) => handleDragStart(e, v)}
                    onDragEnd={handleDragEnd}
                    onClick={() => onSelectViewing(v)}
                    style={{
                      top: `${topPx + 1}px`,
                      height: `${heightPx}px`,
                      left: `calc(${leftPct}% + 3px)`,
                      width: `calc(${widthPct}% - 6px)`,
                    }}
                    className={`group absolute z-10 rounded-xl border pl-2.5 pr-2 py-1 text-left transition-all overflow-hidden ${tone.surface} ${
                      draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    } ${
                      isSelected
                        ? 'ring-2 ring-[#103F35] shadow-md z-20'
                        : 'shadow-[0_1px_2px_rgba(16,63,53,0.06)] hover:-translate-y-[1px] hover:shadow-sm'
                    } ${isLiveFlash ? 'animate-sse-glow z-30 border-[#16C784]' : ''} ${
                      isDragging || isMoving ? 'opacity-50 scale-[0.98]' : ''
                    }`}
                  >
                    {/* Crisp 3px status accent bar */}
                    <span
                      className={`absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full ${tone.bar}`}
                    />

                    <div className="flex items-center justify-between gap-1 leading-none">
                      <span
                        className={`font-mono-tabular text-[10px] font-bold truncate ${tone.timeText}`}
                      >
                        {v.localStartTime}
                        {mode === 'day' ? ` – ${v.localEndTime} ${v.offsetName}` : ''}
                      </span>

                      <div className="flex items-center gap-1 shrink-0">
                        {isLiveFlash && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#16C784] text-[#103F35] px-1.5 py-0.5 text-[9px] font-bold">
                            <Radio className="w-2.5 h-2.5" /> Live
                          </span>
                        )}
                        {mode === 'day' && !isLiveFlash && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${tone.badge}`}
                          >
                            {v.status}
                          </span>
                        )}
                        {draggable && (
                          <GripVertical className="w-3 h-3 opacity-0 group-hover:opacity-55 transition-opacity" />
                        )}
                      </div>
                    </div>

                    <p className="text-[11.5px] font-semibold leading-snug truncate mt-0.5">
                      {v.propertyTitle}
                    </p>

                    {mode === 'day' && heightPx >= 48 && (
                      <div className="mt-0.5 flex items-center gap-3 text-[11px] opacity-75 truncate">
                        <span className="inline-flex items-center gap-1 truncate">
                          <User className="w-3 h-3" /> {v.applicantName}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate font-mono-tabular">
                          <MapPin className="w-3 h-3" /> {v.propertyPostcode} · {v.agentName}
                        </span>
                      </div>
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

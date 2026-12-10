'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { GripVertical, MapPin, MoveVertical, Plus, Radio, User } from 'lucide-react';
import {
  CALENDAR_END_HOUR,
  CALENDAR_START_HOUR,
  computeOverlappingLanes,
  formatDurationLabel,
  getLondonNowInfo,
  getViewingDurationMinutes,
  MAX_VIEWING_DURATION_MINUTES,
  MIN_VIEWING_DURATION_MINUTES,
  minutesToTimeString,
  TIME_SNAP_MINUTES,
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
  onSlotClick: (localDate: string, localStartTime: string, durationMinutes?: number) => void;
  onSelectViewing: (viewing: ViewingDto) => void;
  onMoveViewing: (viewingId: string, localDate: string, localStartTime: string) => void;
  onResizeViewing: (
    viewingId: string,
    localDate: string,
    localStartTime: string,
    durationMinutes: number,
  ) => void;
}

interface ActiveResize {
  viewing: ViewingDto;
  startClientY: number;
  startMins: number;
  origDuration: number;
  currentDuration: number;
}

interface ActiveDragSelect {
  date: string;
  startClientY: number;
  anchorMins: number;
  currentMins: number;
  didDrag: boolean;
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

function computeSelectionRange(sel: ActiveDragSelect): {
  startMins: number;
  endMins: number;
  durationMins: number;
} {
  let startMins = Math.min(sel.anchorMins, sel.currentMins);
  let endMins = Math.max(sel.anchorMins, sel.currentMins);
  startMins = Math.max(
    START_MINUTES,
    Math.min(END_MINUTES - MIN_VIEWING_DURATION_MINUTES, startMins),
  );
  if (endMins <= startMins) {
    endMins = Math.min(END_MINUTES, startMins + 30);
  }
  endMins = Math.min(END_MINUTES, startMins + MAX_VIEWING_DURATION_MINUTES, endMins);
  return {
    startMins,
    endMins,
    durationMins: Math.max(MIN_VIEWING_DURATION_MINUTES, endMins - startMins),
  };
}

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
  onResizeViewing,
}: CalendarGridProps) {
  const [nowInfo, setNowInfo] = useState(() => getLondonNowInfo(agencyTimezone));
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ date: string; time: string } | null>(null);

  const [resizing, setResizing] = useState<ActiveResize | null>(null);
  const resizeRef = useRef<ActiveResize | null>(null);

  const [dragSelect, setDragSelect] = useState<ActiveDragSelect | null>(null);
  const dragSelectRef = useRef<ActiveDragSelect | null>(null);

  const dayColRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const suppressClickRef = useRef(false);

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

  function markSuppressClickBrief() {
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 120);
  }

  function handleDragStart(e: React.DragEvent<HTMLDivElement>, viewing: ViewingDto) {
    const target = e.target as HTMLElement | null;
    if (
      !canEdit ||
      viewing.status === 'cancelled' ||
      resizeRef.current ||
      target?.closest('[data-resize-handle="true"]')
    ) {
      e.preventDefault();
      return;
    }
    dragSelectRef.current = null;
    setDragSelect(null);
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

  function handleResizePointerDown(e: React.PointerEvent<HTMLDivElement>, viewing: ViewingDto) {
    if (!canEdit || viewing.status === 'cancelled' || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();

    const startMins = timeStringToMinutes(viewing.localStartTime);
    const origDuration = getViewingDurationMinutes(viewing.startsAt, viewing.endsAt);
    const initial: ActiveResize = {
      viewing,
      startClientY: e.clientY,
      startMins,
      origDuration,
      currentDuration: origDuration,
    };
    resizeRef.current = initial;
    setResizing(initial);

    const handleWindowMove = (moveEv: PointerEvent) => {
      const active = resizeRef.current;
      if (!active) return;
      const deltaY = moveEv.clientY - active.startClientY;
      const deltaMins =
        Math.round(((deltaY / HOUR_HEIGHT_PX) * 60) / TIME_SNAP_MINUTES) * TIME_SNAP_MINUTES;
      const maxDuration = Math.min(
        MAX_VIEWING_DURATION_MINUTES,
        Math.max(MIN_VIEWING_DURATION_MINUTES, END_MINUTES - active.startMins),
      );
      const nextDuration = Math.max(
        MIN_VIEWING_DURATION_MINUTES,
        Math.min(maxDuration, active.origDuration + deltaMins),
      );
      if (nextDuration !== active.currentDuration) {
        const updated = { ...active, currentDuration: nextDuration };
        resizeRef.current = updated;
        setResizing(updated);
      }
    };

    const handleWindowUp = () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowUp);
      window.removeEventListener('pointercancel', handleWindowUp);

      const final = resizeRef.current;
      resizeRef.current = null;
      setResizing(null);
      markSuppressClickBrief();

      if (final && final.currentDuration !== final.origDuration) {
        onResizeViewing(
          final.viewing.id,
          final.viewing.localDate,
          final.viewing.localStartTime,
          final.currentDuration,
        );
      }
    };

    window.addEventListener('pointermove', handleWindowMove);
    window.addEventListener('pointerup', handleWindowUp);
    window.addEventListener('pointercancel', handleWindowUp);
  }

  function clientYToSnappedMinutes(date: string, clientY: number, floorMode = false): number {
    const colEl = dayColRefs.current[date];
    if (!colEl) return START_MINUTES;
    const rect = colEl.getBoundingClientRect();
    const relY = Math.max(0, Math.min(rect.height, clientY - rect.top));
    const rawMins = START_MINUTES + (relY / HOUR_HEIGHT_PX) * 60;
    const snapped = floorMode
      ? Math.floor(rawMins / TIME_SNAP_MINUTES) * TIME_SNAP_MINUTES
      : Math.round(rawMins / TIME_SNAP_MINUTES) * TIME_SNAP_MINUTES;
    return Math.max(START_MINUTES, Math.min(END_MINUTES, snapped));
  }

  function handleEmptySlotPointerDown(e: React.PointerEvent<HTMLButtonElement>, date: string) {
    if (!canEdit || e.button !== 0 || draggingId || resizeRef.current) return;

    const anchorMins = Math.min(
      END_MINUTES - MIN_VIEWING_DURATION_MINUTES,
      clientYToSnappedMinutes(date, e.clientY, true),
    );
    const initial: ActiveDragSelect = {
      date,
      startClientY: e.clientY,
      anchorMins,
      currentMins: anchorMins + 30,
      didDrag: false,
    };
    dragSelectRef.current = initial;
    setDragSelect(initial);

    const handleWindowMove = (moveEv: PointerEvent) => {
      const active = dragSelectRef.current;
      if (!active) return;
      const movedEnough = active.didDrag || Math.abs(moveEv.clientY - active.startClientY) >= 8;
      if (!movedEnough) return;

      const hoveredMins = clientYToSnappedMinutes(active.date, moveEv.clientY, false);
      const updated: ActiveDragSelect = {
        ...active,
        currentMins: hoveredMins,
        didDrag: true,
      };
      dragSelectRef.current = updated;
      setDragSelect(updated);
    };

    const handleWindowUp = () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowUp);
      window.removeEventListener('pointercancel', handleWindowUp);

      const final = dragSelectRef.current;
      dragSelectRef.current = null;
      setDragSelect(null);

      if (final?.didDrag) {
        markSuppressClickBrief();
        const range = computeSelectionRange(final);
        onSlotClick(final.date, minutesToTimeString(range.startMins), range.durationMins);
      }
    };

    window.addEventListener('pointermove', handleWindowMove);
    window.addEventListener('pointerup', handleWindowUp);
    window.addEventListener('pointercancel', handleWindowUp);
  }

  const activeRangePreview = dragSelect?.didDrag ? computeSelectionRange(dragSelect) : null;

  const firstEditableViewingId = useMemo(
    () => viewings.find((v) => v.status !== 'cancelled')?.id ?? null,
    [viewings],
  );

  return (
    <div
      data-tour="calendar-grid"
      className="hidden md:flex flex-col flex-1 min-w-0 h-full bg-white overflow-hidden select-none"
    >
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

      {/* Live Drag Hint Banner (Move / Resize / Range Select) */}
      {(draggingId || resizing || (dragSelect?.didDrag && activeRangePreview)) && (
        <div className="shrink-0 bg-[#103F35] text-[#9BE9CA] px-4 py-1.5 text-[11px] font-medium flex items-center justify-center gap-2 animate-fade-in">
          {resizing ? (
            <>
              <MoveVertical className="w-3.5 h-3.5 text-[#16C784]" />
              <span>
                Release to set{' '}
                <strong className="text-white">
                  {resizing.viewing.localStartTime} –{' '}
                  {minutesToTimeString(resizing.startMins + resizing.currentDuration)}{' '}
                  {resizing.viewing.offsetName}
                </strong>{' '}
                ({formatDurationLabel(resizing.currentDuration)})
              </span>
            </>
          ) : dragSelect?.didDrag && activeRangePreview ? (
            <>
              <MoveVertical className="w-3.5 h-3.5 text-[#16C784]" />
              <span>
                Release to book{' '}
                <strong className="text-white">
                  {minutesToTimeString(activeRangePreview.startMins)} –{' '}
                  {minutesToTimeString(activeRangePreview.endMins)} {nowInfo.offsetName}
                </strong>{' '}
                ({formatDurationLabel(activeRangePreview.durationMins)})
              </span>
            </>
          ) : (
            <>
              <GripVertical className="w-3.5 h-3.5 text-[#16C784]" />
              <span>
                Drop onto any 30-minute slot to reschedule (checked atomically against double
                bookings)
              </span>
            </>
          )}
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
          const showSelectionGhost =
            dragSelect?.didDrag && dragSelect.date === day.date && activeRangePreview;

          return (
            <div
              key={day.date}
              ref={(el) => {
                dayColRefs.current[day.date] = el;
              }}
              className={`relative border-r last:border-r-0 border-[#E7F3ED] ${
                isTodayCol ? 'bg-[#EFFAF4]/25' : ''
              }`}
              style={{ height: `${TOTAL_HOURS * HOUR_HEIGHT_PX}px` }}
            >
              {/* Hourly Lines + Click/Drag-Select/Drop Targets */}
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
                          onPointerDown={(e) => handleEmptySlotPointerDown(e, day.date)}
                          onClick={() => {
                            if (suppressClickRef.current) return;
                            onSlotClick(day.date, slotTop, 30);
                          }}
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
                          onPointerDown={(e) => handleEmptySlotPointerDown(e, day.date)}
                          onClick={() => {
                            if (suppressClickRef.current) return;
                            onSlotClick(day.date, slotHalf, 30);
                          }}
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

              {/* Drag-to-Select Live Time Range Ghost */}
              {showSelectionGhost && activeRangePreview && (
                <div
                  className="pointer-events-none absolute inset-x-1 z-30 rounded-xl border-2 border-[#16C784] bg-[#16C784]/20 px-2.5 py-1.5 shadow-md"
                  style={{
                    top: `${((activeRangePreview.startMins - START_MINUTES) / 60) * HOUR_HEIGHT_PX + 1}px`,
                    height: `${Math.max(24, (activeRangePreview.durationMins / 60) * HOUR_HEIGHT_PX - 2)}px`,
                  }}
                >
                  <div className="flex items-center justify-between gap-1 font-mono-tabular text-[10px] font-bold text-[#103F35]">
                    <span>
                      {minutesToTimeString(activeRangePreview.startMins)} –{' '}
                      {minutesToTimeString(activeRangePreview.endMins)}
                    </span>
                    <span className="rounded-full bg-[#103F35] text-[#9BE9CA] px-1.5 py-0.5 text-[9px]">
                      {formatDurationLabel(activeRangePreview.durationMins)}
                    </span>
                  </div>
                  {activeRangePreview.durationMins >= 45 && (
                    <p className="text-[11px] font-semibold text-[#103F35] mt-0.5 truncate">
                      New Viewing Slot
                    </p>
                  )}
                </div>
              )}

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
                const actualDurationMins = getViewingDurationMinutes(v.startsAt, v.endsAt);
                const isResizingThis = resizing?.viewing.id === v.id;
                const displayDurationMins = isResizingThis
                  ? resizing.currentDuration
                  : actualDurationMins;
                const displayEndTime = isResizingThis
                  ? minutesToTimeString(startMins + displayDurationMins)
                  : v.localEndTime;

                const topPx = Math.max(0, ((startMins - START_MINUTES) / 60) * HOUR_HEIGHT_PX);
                const heightPx = Math.max(24, (displayDurationMins / 60) * HOUR_HEIGHT_PX - 3);
                const widthPct = 100 / totalLanes;
                const leftPct = lane * widthPct;

                const tone = CARD_TONE[v.status];
                const isSelected = v.id === selectedViewingId;
                const isLiveFlash = highlightedViewingIds.has(v.id);
                const isDragging = draggingId === v.id;
                const isMoving = movingViewingId === v.id;
                const draggable = canEdit && v.status !== 'cancelled';

                return (
                  <div
                    key={v.id}
                    data-tour={v.id === firstEditableViewingId ? 'calendar-card' : undefined}
                    role="button"
                    tabIndex={0}
                    draggable={draggable && !isResizingThis}
                    onDragStart={(e) => handleDragStart(e, v)}
                    onDragEnd={handleDragEnd}
                    onClick={() => {
                      if (suppressClickRef.current) return;
                      onSelectViewing(v);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectViewing(v);
                      }
                    }}
                    style={{
                      top: `${topPx + 1}px`,
                      height: `${heightPx}px`,
                      left: `calc(${leftPct}% + 3px)`,
                      width: `calc(${widthPct}% - 6px)`,
                    }}
                    className={`group absolute rounded-xl border pl-2.5 pr-1.5 ${
                      heightPx < 38 ? 'py-0.5' : 'py-1'
                    } text-left transition-all overflow-hidden ${tone.surface} ${
                      draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    } ${
                      isResizingThis
                        ? 'z-30 ring-2 ring-[#16C784] shadow-lg'
                        : isSelected
                          ? 'ring-2 ring-[#103F35] shadow-md z-20'
                          : 'z-10 shadow-[0_1px_2px_rgba(16,63,53,0.06)] hover:-translate-y-[1px] hover:shadow-sm'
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
                        className={`font-mono-tabular text-[10px] font-bold whitespace-nowrap truncate ${tone.timeText}`}
                      >
                        {v.localStartTime}–{displayEndTime}
                        {mode === 'day' ? ` ${v.offsetName}` : ''}
                      </span>

                      <div className="flex items-center gap-1 shrink-0">
                        {(displayDurationMins !== 30 || isResizingThis) && (
                          <span
                            className={`rounded-full px-1.5 py-[1px] font-mono-tabular text-[9px] font-bold ${
                              isResizingThis ? 'bg-[#103F35] text-[#9BE9CA]' : tone.badge
                            }`}
                          >
                            {formatDurationLabel(displayDurationMins)}
                          </span>
                        )}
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
                        {draggable && mode === 'day' && (
                          <GripVertical className="w-3 h-3 opacity-0 group-hover:opacity-55 transition-opacity" />
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] font-semibold leading-tight truncate mt-0.5">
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

                    {/* Bottom Edge Drag-to-Resize Handle */}
                    {draggable && (
                      <div
                        data-resize-handle="true"
                        draggable={false}
                        title="Drag bottom edge to expand or shorten duration"
                        onPointerDown={(e) => handleResizePointerDown(e, v)}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute inset-x-0 bottom-0 h-2.5 flex items-center justify-center cursor-ns-resize touch-none group/resize z-20"
                      >
                        <span
                          className={`h-1 w-7 rounded-full transition-colors ${
                            isResizingThis
                              ? 'bg-[#16C784]'
                              : 'bg-[#103F35]/0 group-hover:bg-[#103F35]/25 group-hover/resize:bg-[#16C784]'
                          }`}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

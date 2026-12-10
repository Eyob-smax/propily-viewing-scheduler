'use client';

import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { GripVertical, MoveHorizontal } from 'lucide-react';
import {
  buildEndTimeOptions,
  CALENDAR_END_HOUR,
  formatDurationLabel,
  MAX_VIEWING_DURATION_MINUTES,
  MIN_VIEWING_DURATION_MINUTES,
  minutesToTimeString,
  TIME_SNAP_MINUTES,
  timeStringToMinutes,
  VIEWING_DURATION_PRESETS,
} from '@/lib/calendar-dates';

interface DurationExpandControlProps {
  startTime: string;
  durationMinutes: number;
  onChangeDuration: (minutes: number) => void;
  offsetName?: string;
  disabled?: boolean;
}

export function DurationExpandControl({
  startTime,
  durationMinutes,
  onChangeDuration,
  offsetName = 'UK',
  disabled = false,
}: DurationExpandControlProps) {
  const selectId = useId();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const startMins = timeStringToMinutes(startTime);
  const maxDayDuration = Math.min(
    MAX_VIEWING_DURATION_MINUTES,
    Math.max(MIN_VIEWING_DURATION_MINUTES, CALENDAR_END_HOUR * 60 - startMins),
  );
  const clampedDuration = Math.max(
    MIN_VIEWING_DURATION_MINUTES,
    Math.min(maxDayDuration, durationMinutes),
  );
  const endTime = minutesToTimeString(startMins + clampedDuration);
  const endOptions = useMemo(() => buildEndTimeOptions(startTime), [startTime]);

  // Use a 3h scale by default so 15m steps feel roomy, expanding automatically if > 3h
  const trackMaxMinutes = Math.max(
    MIN_VIEWING_DURATION_MINUTES,
    clampedDuration > 180 ? maxDayDuration : Math.min(180, maxDayDuration),
  );

  const fillPct = Math.max(8, Math.min(100, (clampedDuration / trackMaxMinutes) * 100));

  const updateDurationFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track || disabled) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;

      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const rawMinutes = ratio * trackMaxMinutes;
      const snapped = Math.round(rawMinutes / TIME_SNAP_MINUTES) * TIME_SNAP_MINUTES;
      const next = Math.max(
        MIN_VIEWING_DURATION_MINUTES,
        Math.min(maxDayDuration, snapped || MIN_VIEWING_DURATION_MINUTES),
      );
      if (next !== clampedDuration) {
        onChangeDuration(next);
      }
    },
    [clampedDuration, disabled, maxDayDuration, onChangeDuration, trackMaxMinutes],
  );

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateDurationFromClientX(e.clientX);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || disabled) return;
    updateDurationFromClientX(e.clientX);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChangeDuration(Math.min(maxDayDuration, clampedDuration + TIME_SNAP_MINUTES));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChangeDuration(Math.max(MIN_VIEWING_DURATION_MINUTES, clampedDuration - TIME_SNAP_MINUTES));
    }
  }

  return (
    <div className="rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/55 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={selectId}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#103F35]"
        >
          <MoveHorizontal className="w-3.5 h-3.5 text-[#0EA56B]" />
          <span>Duration &amp; End Time</span>
        </label>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#BFEAD5] px-2.5 py-0.5 font-mono-tabular text-[11px] font-bold text-[#103F35]">
          <span>
            {startTime} – {endTime} {offsetName}
          </span>
          <span className="text-[#0EA56B]">· {formatDurationLabel(clampedDuration)}</span>
        </span>
      </div>

      {/* End time picker */}
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-medium text-[#4A625B] shrink-0">Ends at</span>
        <select
          id={selectId}
          disabled={disabled}
          value={String(clampedDuration)}
          onChange={(e) => onChangeDuration(Number(e.target.value))}
          className="flex-1 rounded-xl border border-[#D6EDE3] bg-white focus:border-[#103F35] px-3 py-1.5 text-xs font-mono-tabular text-[#103F35] outline-none disabled:opacity-60"
        >
          {endOptions.map((opt) => (
            <option key={opt.durationMinutes} value={String(opt.durationMinutes)}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Draggable expand slider bar */}
      <div className="space-y-1">
        <div
          ref={trackRef}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label="Drag handle horizontally to expand or shorten viewing duration"
          aria-valuemin={MIN_VIEWING_DURATION_MINUTES}
          aria-valuemax={maxDayDuration}
          aria-valuenow={clampedDuration}
          aria-valuetext={`${formatDurationLabel(clampedDuration)}, ends at ${endTime}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown}
          className={`relative h-9 rounded-xl border bg-white overflow-hidden select-none touch-none transition-colors ${
            dragging
              ? 'border-[#16C784] ring-2 ring-[#16C784]/25 cursor-ew-resize'
              : disabled
                ? 'border-[#D6EDE3] opacity-60 cursor-not-allowed'
                : 'border-[#D6EDE3] hover:border-[#16C784] cursor-ew-resize'
          }`}
        >
          <div
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#103F35] to-[#0E6A51] flex items-center justify-between pl-2.5 pr-1 text-white transition-[width] duration-75"
            style={{ width: `${fillPct}%` }}
          >
            <span className="font-mono-tabular text-[11px] font-bold truncate">
              {formatDurationLabel(clampedDuration)}
            </span>
            <span
              aria-hidden="true"
              className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md bg-white/15 border border-white/25 text-[#9BE9CA]"
            >
              <GripVertical className="w-3 h-3" />
            </span>
          </div>

          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono-tabular text-[10px] font-medium text-[#4A625B]/65">
            {fillPct < 74 ? 'Drag edge to expand' : ''}
          </span>
        </div>

        {/* Quick duration presets */}
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {VIEWING_DURATION_PRESETS.map((preset) => {
            const unavailable = preset > maxDayDuration;
            const active = clampedDuration === preset;
            return (
              <button
                key={preset}
                type="button"
                disabled={disabled || unavailable}
                onClick={() => onChangeDuration(preset)}
                className={`rounded-lg px-2 py-1 text-[11px] font-mono-tabular font-semibold transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#103F35] text-white'
                    : 'bg-white border border-[#D6EDE3] text-[#4A625B] hover:border-[#16C784] hover:text-[#103F35]'
                }`}
              >
                {formatDurationLabel(preset)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

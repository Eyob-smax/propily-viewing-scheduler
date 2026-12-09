'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthYear, getMonthGridDays, shiftLocalMonth } from '@/lib/calendar-dates';

interface MiniCalendarProps {
  selectedDate: string;
  agencyTimezone: string;
  activeDates: Set<string>;
  onSelectDate: (date: string) => void;
}

const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function MiniCalendar({
  selectedDate,
  agencyTimezone,
  activeDates,
  onSelectDate,
}: MiniCalendarProps) {
  const [visibleMonthAnchor, setVisibleMonthAnchor] = useState(selectedDate);

  // Sync displayed month when user navigates to another month from toolbar or DST pills
  useEffect(() => {
    if (selectedDate.slice(0, 7) !== visibleMonthAnchor.slice(0, 7)) {
      setVisibleMonthAnchor(selectedDate);
    }
  }, [selectedDate, visibleMonthAnchor]);

  const cells = useMemo(
    () => getMonthGridDays(visibleMonthAnchor, agencyTimezone),
    [visibleMonthAnchor, agencyTimezone],
  );

  const monthLabel = useMemo(
    () => formatMonthYear(visibleMonthAnchor, agencyTimezone),
    [visibleMonthAnchor, agencyTimezone],
  );

  return (
    <div className="select-none">
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-xs font-semibold text-[#103F35] tracking-tight">{monthLabel}</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setVisibleMonthAnchor((d) => shiftLocalMonth(d, -1, agencyTimezone))}
            aria-label="Previous month"
            className="h-6 w-6 inline-flex items-center justify-center rounded-md text-[#4A625B] hover:bg-[#D6EDE3]/50 hover:text-[#103F35] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setVisibleMonthAnchor((d) => shiftLocalMonth(d, 1, agencyTimezone))}
            aria-label="Next month"
            className="h-6 w-6 inline-flex items-center justify-center rounded-md text-[#4A625B] hover:bg-[#D6EDE3]/50 hover:text-[#103F35] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {WEEKDAY_HEADERS.map((letter, idx) => (
          <div
            key={`${letter}-${idx}`}
            className="text-[10px] font-semibold text-[#4A625B]/70 py-1"
          >
            {letter}
          </div>
        ))}

        {cells.map((cell) => {
          const isSelected = cell.date === selectedDate;
          const hasViewing = activeDates.has(cell.date);

          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => onSelectDate(cell.date)}
              className={`relative h-7 w-7 mx-auto rounded-lg text-[11px] font-medium tabular-nums flex flex-col items-center justify-center transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#103F35] text-white font-semibold shadow-xs'
                  : cell.isToday
                    ? 'bg-[#16C784]/18 text-[#103F35] font-bold ring-1 ring-[#16C784]/50'
                    : cell.inCurrentMonth
                      ? 'text-[#103F35] hover:bg-[#D6EDE3]/50'
                      : 'text-[#4A625B]/40 hover:bg-[#D6EDE3]/30'
              }`}
            >
              <span>{cell.dayNumber}</span>
              {hasViewing && (
                <span
                  className={`absolute bottom-0.5 h-1 w-1 rounded-full ${
                    isSelected ? 'bg-[#16C784]' : 'bg-[#0EA56B]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

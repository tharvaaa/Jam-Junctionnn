/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";

interface CalendarPickerProps {
  value: string; // YYYY-MM-DD
  onChange: (dateStr: string) => void;
  label?: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

function toISODate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export default function CalendarPicker({ value, onChange }: CalendarPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const parsedSelected = (() => {
    const parts = value.split("-").map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return { year: parts[0], month: parts[1] - 1, day: parts[2] };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
  })();

  const [viewYear, setViewYear] = useState(parsedSelected.year);
  const [viewMonth, setViewMonth] = useState(parsedSelected.month);

  useEffect(() => {
    setViewYear(parsedSelected.year);
    setViewMonth(parsedSelected.month);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const now = new Date();
  const todayISO = toISODate(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowISO = toISODate(tomorrowDate.getFullYear(), tomorrowDate.getMonth(), tomorrowDate.getDate());

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    onChange(toISODate(viewYear, viewMonth, day));
    setIsOpen(false);
  };

  const formattedDisplay = (() => {
    try {
      const d = new Date(`${value}T00:00:00`);
      return d.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric"
      });
    } catch {
      return value;
    }
  })();

  return (
    <div className="relative" ref={containerRef}>
      {/* Trigger Box */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-3 py-2 rounded-xl text-xs text-white border input-interactive bg-black/50 hover:border-purple-500/60 focus:outline-none focus:border-purple-400 flex items-center justify-between gap-2 cursor-pointer transition-all"
      >
        <span className="flex items-center gap-2 font-mono truncate">
          <CalendarIcon className="h-3.5 w-3.5 text-purple-400 shrink-0" />
          <span className="font-bold truncate">{formattedDisplay}</span>
        </span>
        <span className="text-[10px] font-mono text-purple-300 bg-purple-500/15 border border-purple-500/30 px-1.5 py-0.5 rounded shrink-0">
          {isOpen ? "Close" : "Pick"}
        </span>
      </button>

      {/* Compact Small Box Calendar Popover */}
      {isOpen && (
        <div className="absolute left-0 right-0 sm:right-auto mt-2 z-50 sm:w-80 bg-[#14141E]/95 backdrop-blur-2xl border border-purple-500/40 rounded-2xl p-3.5 sm:p-4 shadow-2xl shadow-black/90 animate-fadeIn">
          {/* Header Month & Year Navigation */}
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-gray-300 hover:text-white transition-colors cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <span className="text-xs font-bold uppercase tracking-wider text-white font-mono">
              {MONTHS[viewMonth]} {viewYear}
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-gray-300 hover:text-white transition-colors cursor-pointer"
                title="Next Month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-gray-400 hover:text-white transition-colors cursor-pointer"
                title="Close calendar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Quick Day Shortcuts */}
          <div className="flex items-center gap-1.5 mb-3">
            <button
              type="button"
              onClick={() => {
                onChange(todayISO);
                setIsOpen(false);
              }}
              className={`flex-1 py-1 rounded-lg text-[11px] font-mono font-bold border cursor-pointer transition-all ${
                value === todayISO
                  ? "bg-purple-600 border-purple-500 text-white"
                  : "bg-white/5 border-white/10 text-gray-300 hover:text-white"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(tomorrowISO);
                setIsOpen(false);
              }}
              className={`flex-1 py-1 rounded-lg text-[11px] font-mono font-bold border cursor-pointer transition-all ${
                value === tomorrowISO
                  ? "bg-purple-600 border-purple-500 text-white"
                  : "bg-white/5 border-white/10 text-gray-300 hover:text-white"
              }`}
            >
              Tomorrow
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
            {WEEKDAYS.map((wd) => (
              <span key={wd} className="text-[10px] font-mono font-bold text-gray-500 uppercase py-1">
                {wd}
              </span>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <div key={`empty-${idx}`} className="h-8" />
            ))}

            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = toISODate(viewYear, viewMonth, day);
              const isSelected = iso === value;
              const isToday = iso === todayISO;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  className={`h-8 w-full rounded-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center justify-center ${
                    isSelected
                      ? "bg-purple-600 text-white shadow-md shadow-purple-600/40 ring-1 ring-purple-400"
                      : isToday
                      ? "bg-purple-500/20 text-purple-300 border border-purple-500/40 hover:bg-purple-500/30"
                      : "text-gray-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

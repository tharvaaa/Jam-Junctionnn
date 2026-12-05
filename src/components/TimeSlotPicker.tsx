/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from "react";
import { Clock, X, Check } from "lucide-react";

interface TimeSlotPickerProps {
  startTime: string; // HH:mm (24h)
  endTime: string; // HH:mm (24h)
  hours: number;
  onStartTimeChange: (newStart: string) => void;
  onEndTimeChange: (newEnd: string) => void;
  onApplyDuration: (newHours: number) => void;
}

const HOURS_12 = ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"];
const MINUTES_LIST = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];
const DURATION_PRESETS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5];

function to12Hour(time24: string): { hour12: string; minute: string; period: "AM" | "PM" } {
  const [hStr, mStr] = time24.split(":");
  const h24 = parseInt(hStr || "0", 10);
  const minute = MINUTES_LIST.includes(mStr)
    ? mStr
    : String(parseInt(mStr || "0", 10)).padStart(2, "0");
  const period: "AM" | "PM" = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12: String(h12), minute, period };
}

function to24Hour(hour12: string, minute: string, period: "AM" | "PM"): string {
  const h = parseInt(hour12, 10) || 12;
  let h24 = h;
  if (period === "AM") {
    h24 = h === 12 ? 0 : h;
  } else {
    h24 = h === 12 ? 12 : h + 12;
  }
  return `${String(h24).padStart(2, "0")}:${minute}`;
}

export function formatTime12(time24: string): string {
  const { hour12, minute, period } = to12Hour(time24);
  return `${hour12}:${minute} ${period}`;
}

export default function TimeSlotPicker({
  startTime,
  endTime,
  hours,
  onStartTimeChange,
  onEndTimeChange,
  onApplyDuration
}: TimeSlotPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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

  const start12 = to12Hour(startTime);
  const end12 = to12Hour(endTime);

  return (
    <div className="relative" ref={containerRef}>
      {/* Trigger Box */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-3.5 py-2.5 rounded-xl text-sm text-slate-900 dark:text-slate-100 input-interactive flex items-center justify-between gap-2 cursor-pointer transition-colors"
      >
        <span className="flex items-center gap-2 font-mono text-xs sm:text-[13px] truncate tabular-nums">
          <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
          <span className="font-semibold truncate">
            {formatTime12(startTime)} – {formatTime12(endTime)}
          </span>
          <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">({hours}h)</span>
        </span>
        <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 px-2 py-0.5 rounded-md shrink-0">
          {isOpen ? "Close" : "Pick"}
        </span>
      </button>

      {/* Time Slot Popover */}
      {isOpen && (
        <div className="absolute left-0 right-0 mt-2 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 shadow-xl shadow-slate-900/10 dark:shadow-black/50 space-y-3.5 animate-fadeIn">
          {/* Header */}
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Select Time Slot &amp; Duration
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              title="Close time picker"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Start & End 12-Hour Pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Start Time */}
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Start Time
              </span>
              <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 font-mono">
                <select
                  aria-label="Start Hour"
                  value={start12.hour12}
                  onChange={(e) =>
                    onStartTimeChange(to24Hour(e.target.value, start12.minute, start12.period))
                  }
                  className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1.5 text-sm sm:text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500 cursor-pointer"
                >
                  {HOURS_12.map((h) => (
                    <option key={`sh-${h}`} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                <span className="text-slate-400 dark:text-slate-500 font-bold text-xs">:</span>
                <select
                  aria-label="Start Minute"
                  value={start12.minute}
                  onChange={(e) =>
                    onStartTimeChange(to24Hour(start12.hour12, e.target.value, start12.period))
                  }
                  className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1.5 text-sm sm:text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500 cursor-pointer"
                >
                  {MINUTES_LIST.map((m) => (
                    <option key={`sm-${m}`} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Start AM or PM"
                  value={start12.period}
                  onChange={(e) =>
                    onStartTimeChange(
                      to24Hour(start12.hour12, start12.minute, e.target.value as "AM" | "PM")
                    )
                  }
                  className="bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 rounded-lg px-2 py-1.5 text-sm sm:text-xs font-bold text-teal-800 dark:text-teal-300 focus:outline-none focus:border-teal-500 cursor-pointer shrink-0"
                >
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>
            </div>

            {/* End Time */}
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                End Time
              </span>
              <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 font-mono">
                <select
                  aria-label="End Hour"
                  value={end12.hour12}
                  onChange={(e) =>
                    onEndTimeChange(to24Hour(e.target.value, end12.minute, end12.period))
                  }
                  className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1.5 text-sm sm:text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500 cursor-pointer"
                >
                  {HOURS_12.map((h) => (
                    <option key={`eh-${h}`} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                <span className="text-slate-400 dark:text-slate-500 font-bold text-xs">:</span>
                <select
                  aria-label="End Minute"
                  value={end12.minute}
                  onChange={(e) =>
                    onEndTimeChange(to24Hour(end12.hour12, e.target.value, end12.period))
                  }
                  className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1.5 text-sm sm:text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500 cursor-pointer"
                >
                  {MINUTES_LIST.map((m) => (
                    <option key={`em-${m}`} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="End AM or PM"
                  value={end12.period}
                  onChange={(e) =>
                    onEndTimeChange(
                      to24Hour(end12.hour12, end12.minute, e.target.value as "AM" | "PM")
                    )
                  }
                  className="bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 rounded-lg px-2 py-1.5 text-sm sm:text-xs font-bold text-teal-800 dark:text-teal-300 focus:outline-none focus:border-teal-500 cursor-pointer shrink-0"
                >
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>
            </div>
          </div>

          {/* Quick Duration Presets */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Quick Duration
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {DURATION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onApplyDuration(preset)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer border ${
                    hours === preset
                      ? "bg-teal-600 dark:bg-teal-500 border-teal-600 dark:border-teal-500 text-white dark:text-slate-950 shadow-xs"
                      : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  {preset}h
                </button>
              ))}
            </div>
          </div>

          {/* Footer Summary + Done */}
          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-xs font-mono font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
              {formatTime12(startTime)} – {formatTime12(endTime)} ({hours}h)
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Done</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { Booking } from "../types";
import { Plus, Minus, Check, Phone, MessageSquare } from "lucide-react";

interface LiveCountdownProps {
  booking: Booking;
  onUpdateBookingStatus?: (id: string, newStatus: any, updates?: Partial<Booking>) => void;
  onUpdateBooking?: (id: string, updates: Partial<Booking>) => void;
  compact?: boolean;
}

export default function LiveCountdown({
  booking,
  onUpdateBookingStatus,
  onUpdateBooking,
  compact = false
}: LiveCountdownProps) {
  const [, setTick] = useState(0);

  // Ticking interval every second for live countdown
  useEffect(() => {
    const timer = setInterval(() => {
      setTick((t) => t + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const durationMs = (booking.hours || 1) * 3600 * 1000;
  const startMs = booking.startedAt
    ? new Date(booking.startedAt).getTime()
    : booking.createdAt
    ? new Date(booking.createdAt).getTime()
    : Date.now();
  const endMs = startMs + durationMs;
  const now = Date.now();
  const remainingMs = endMs - now;
  const isOvertime = remainingMs <= 0;
  const elapsedMs = Math.max(0, now - startMs);
  const percentElapsed = Math.min(100, Math.max(0, Math.round((elapsedMs / durationMs) * 100)));

  const absDiff = Math.abs(remainingMs);
  const hoursLeft = Math.floor(absDiff / 3600000);
  const minsLeft = Math.floor((absDiff % 3600000) / 60000);
  const secsLeft = Math.floor((absDiff % 60000) / 1000);

  const formattedTime =
    hoursLeft > 0
      ? `${hoursLeft}h ${String(minsLeft).padStart(2, "0")}m ${String(secsLeft).padStart(2, "0")}s`
      : `${String(minsLeft).padStart(2, "0")}:${String(secsLeft).padStart(2, "0")}`;

  const cleanPhone = booking.phoneNumber ? booking.phoneNumber.replace(/[^\d+]/g, "") : "";

  const handleAdjustDuration = (deltaMinutes: number) => {
    const deltaHours = deltaMinutes / 60;
    const rawHours = booking.hours + deltaHours;
    const newHours = Math.max(0.25, Math.min(24, Math.round(rawHours * 4) / 4));
    if (newHours === booking.hours) return;
    const newTotal = Math.round(booking.finalRate * newHours);
    if (onUpdateBooking) {
      onUpdateBooking(booking.id, { hours: newHours, totalAmount: newTotal });
    } else if (onUpdateBookingStatus) {
      onUpdateBookingStatus(booking.id, "Live Now", { hours: newHours, totalAmount: newTotal });
    }
  };

  const canReduceBy = (mins: number) => Math.round((booking.hours - mins / 60) * 4) / 4 >= 0.25;
  const canExtendBy = (mins: number) => Math.round((booking.hours + mins / 60) * 4) / 4 <= 24;

  const handleComplete = () => {
    if (onUpdateBookingStatus) {
      onUpdateBookingStatus(booking.id, "Completed");
    }
  };

  if (compact) {
    return (
      <div
        className={`p-2.5 rounded-xl border space-y-2 text-xs ${
          isOvertime
            ? "bg-rose-100/80 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-100"
            : "bg-white dark:bg-slate-900 border-rose-200 dark:border-rose-900/70 text-slate-800 dark:text-slate-100"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
            </span>
            <span className="font-semibold uppercase text-[10px] tracking-wider text-rose-700 dark:text-rose-400">
              {isOvertime ? "Overtime" : "Live Left"}
            </span>
            <span className="font-mono font-bold text-sm tracking-tight text-slate-900 dark:text-white bg-rose-50 dark:bg-rose-950/70 px-2 py-0.5 rounded-md border border-rose-200 dark:border-rose-800 tabular-nums">
              {isOvertime ? `+${formattedTime}` : formattedTime}
            </span>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              ({booking.hours}h)
            </span>
          </div>

          {booking.phoneNumber && (
            <a
              href={`tel:${cleanPhone}`}
              className="flex items-center gap-1 font-mono text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold"
            >
              <Phone className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              <span>{booking.phoneNumber}</span>
            </a>
          )}
        </div>

        {(onUpdateBooking || onUpdateBookingStatus) && (
          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mr-0.5">Extend:</span>
              {[
                { mins: 15, label: "+15m" },
                { mins: 30, label: "+30m" },
                { mins: 60, label: "+1h" }
              ].map((opt) => (
                <button
                  key={`compact-ext-${opt.mins}`}
                  type="button"
                  disabled={!canExtendBy(opt.mins)}
                  onClick={() => handleAdjustDuration(opt.mins)}
                  className="px-1.5 py-0.5 rounded-md bg-slate-50 hover:bg-teal-50 dark:bg-slate-800 dark:hover:bg-teal-950/70 border border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-700 text-slate-700 dark:text-slate-200 hover:text-teal-800 dark:hover:text-teal-300 text-[11px] font-mono font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mr-0.5">Reduce:</span>
              {[
                { mins: 15, label: "-15m" },
                { mins: 30, label: "-30m" },
                { mins: 60, label: "-1h" }
              ].map((opt) => (
                <button
                  key={`compact-red-${opt.mins}`}
                  type="button"
                  disabled={!canReduceBy(opt.mins)}
                  onClick={() => handleAdjustDuration(-opt.mins)}
                  className="px-1.5 py-0.5 rounded-md bg-slate-50 hover:bg-amber-50 dark:bg-slate-800 dark:hover:bg-amber-950/70 border border-slate-200 dark:border-slate-700 hover:border-amber-300 dark:hover:border-amber-700 text-slate-700 dark:text-slate-200 hover:text-amber-800 dark:hover:text-amber-300 text-[11px] font-mono font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`p-4 rounded-xl border transition-colors ${
        isOvertime
          ? "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800"
          : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700"
      }`}
    >
      {/* Top countdown header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-3 w-3 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500"></span>
          </div>
          <div>
            <span className="text-[11px] uppercase font-semibold tracking-wider text-rose-700 dark:text-rose-400 block">
              {isOvertime ? "Session Overtime Alert" : "Ongoing Session Live Countdown"}
            </span>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span
                className={`text-2xl sm:text-3xl font-extrabold font-mono tracking-tight tabular-nums ${
                  isOvertime ? "text-rose-700 dark:text-rose-300" : "text-slate-900 dark:text-white"
                }`}
              >
                {isOvertime ? `+${formattedTime} Over` : `${formattedTime} Left`}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">({booking.hours}h slot)</span>
            </div>
          </div>
        </div>

        {/* Client Mobile Number Display with Direct Call & WhatsApp buttons */}
        {booking.phoneNumber ? (
          <div className="flex items-center gap-2.5 bg-white dark:bg-slate-900 p-2 px-3 rounded-xl border border-emerald-200 dark:border-emerald-800">
            <div className="text-left">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-medium block">
                Client Mobile
              </span>
              <a
                href={`tel:${cleanPhone}`}
                className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 flex items-center gap-1.5 transition-colors"
                title="Click to call client"
              >
                <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{booking.phoneNumber}</span>
              </a>
            </div>

            <div className="flex items-center gap-1 pl-2.5 border-l border-slate-200 dark:border-slate-700">
              <a
                href={`https://wa.me/${cleanPhone.replace("+", "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 px-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition-colors text-xs font-semibold flex items-center gap-1"
                title="Message on WhatsApp"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            No client phone registered
          </div>
        )}
      </div>

      {/* Visual Elapsed Progress Bar */}
      <div className="mt-3.5 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          <span>Progress: {percentElapsed}% elapsed</span>
          <span>
            {isOvertime ? "Slot completed — wrap up" : `${Math.max(0, 100 - percentElapsed)}% remaining`}
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 rounded-full ${
              isOvertime
                ? "bg-rose-600 dark:bg-rose-500 w-full"
                : percentElapsed > 85
                ? "bg-amber-500"
                : "bg-teal-600 dark:bg-teal-400"
            }`}
            style={{ width: `${percentElapsed}%` }}
          />
        </div>
      </div>

      {/* Engineer Live Controls: Extend/Reduce Duration & Settle/Complete */}
      <div className="mt-3.5 pt-3 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-0.5">Extend:</span>
            {[
              { mins: 15, label: "+15m", title: "Extend booking by 15 minutes" },
              { mins: 30, label: "+30m", title: "Extend booking by 30 minutes" },
              { mins: 60, label: "+1 hr", title: "Extend booking by 1 hour" }
            ].map((opt) => (
              <button
                key={`ext-${opt.mins}`}
                type="button"
                disabled={!canExtendBy(opt.mins)}
                onClick={() => handleAdjustDuration(opt.mins)}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-teal-50 dark:bg-slate-900 dark:hover:bg-teal-950/70 border border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-700 text-slate-700 dark:text-slate-200 hover:text-teal-800 dark:hover:text-teal-300 text-xs font-mono font-semibold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                title={opt.title}
              >
                <Plus className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-0.5">Reduce:</span>
            {[
              { mins: 15, label: "-15m", title: "Reduce booking by 15 minutes" },
              { mins: 30, label: "-30m", title: "Reduce booking by 30 minutes" },
              { mins: 60, label: "-1 hr", title: "Reduce booking by 1 hour" }
            ].map((opt) => (
              <button
                key={`red-${opt.mins}`}
                type="button"
                disabled={!canReduceBy(opt.mins)}
                onClick={() => handleAdjustDuration(-opt.mins)}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 dark:bg-slate-900 dark:hover:bg-amber-950/70 border border-slate-200 dark:border-slate-700 hover:border-amber-300 dark:hover:border-amber-700 text-slate-700 dark:text-slate-200 hover:text-amber-800 dark:hover:text-amber-300 text-xs font-mono font-semibold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                title={opt.title}
              >
                <Minus className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {onUpdateBookingStatus && (
          <button
            type="button"
            onClick={handleComplete}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            title="Finish ongoing session and mark settled"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Complete Session</span>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, FormEvent } from "react";
import { Booking, BookingStatus, BookingType } from "../types";
import {
  X,
  Check,
  Pencil,
  Phone,
  Music,
  Mic2,
  FileAudio,
  IndianRupee
} from "lucide-react";
import CalendarPicker from "./CalendarPicker";
import TimeSlotPicker, { formatTime12 } from "./TimeSlotPicker";

interface EditBookingModalProps {
  booking: Booking;
  onSave: (id: string, updates: Partial<Booking>) => Promise<void> | void;
  onClose: () => void;
}

function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
}

function minutesToTime(totalMins: number): string {
  const wrapped = ((totalMins % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function calculateDurationHours(startStr: string, endStr: string): number {
  const startM = timeToMinutes(startStr);
  const endM = timeToMinutes(endStr);
  let diff = endM - startM;
  if (diff <= 0) {
    diff += 1440;
  }
  const hrs = Math.round((diff / 60) * 100) / 100;
  return Math.max(0.25, Math.min(24, hrs));
}

function parseSingleTimeTo24h(raw: string): string | null {
  const trimmed = raw.trim();
  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = parseInt(match12[2], 10);
    const period = match12[3].toUpperCase();
    if (period === "AM") {
      h = h === 12 ? 0 : h;
    } else {
      h = h === 12 ? 12 : h + 12;
    }
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h = Math.max(0, Math.min(23, parseInt(match24[1], 10)));
    const m = Math.max(0, Math.min(59, parseInt(match24[2], 10)));
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  return null;
}

function parseTimeSlotRange(timeSlot: string, fallbackHours: number): { start: string; end: string } {
  const parts = (timeSlot || "").split("-").map((s) => s.trim());
  const parsedStart = parts[0] ? parseSingleTimeTo24h(parts[0]) : null;
  const parsedEnd = parts[1] ? parseSingleTimeTo24h(parts[1]) : null;

  const start = parsedStart || "14:00";
  if (parsedEnd) {
    return { start, end: parsedEnd };
  }
  const startMins = timeToMinutes(start);
  const durMins = Math.round(Math.max(0.25, Math.min(24, fallbackHours || 2)) * 60);
  return { start, end: minutesToTime(startMins + durMins) };
}

function getDefaultRateForType(type: BookingType): number {
  if (type === "Jam") return 350;
  if (type === "Karaoke") return 400;
  return 600;
}

export default function EditBookingModal({ booking, onSave, onClose }: EditBookingModalProps) {
  const initialRange = parseTimeSlotRange(booking.timeSlot, booking.hours);

  const [clientName, setClientName] = useState(booking.clientName || "");
  const [phoneNumber, setPhoneNumber] = useState(booking.phoneNumber || "");
  const [date, setDate] = useState(booking.date || "");
  const [startTime, setStartTime] = useState(initialRange.start);
  const [endTime, setEndTime] = useState(initialRange.end);
  const [hours, setHours] = useState<number>(booking.hours || 1);
  const [sessionType, setSessionType] = useState<BookingType>(booking.type || "Jam");
  const [hourlyRate, setHourlyRate] = useState<number>(booking.finalRate || 350);
  const [advancePaid, setAdvancePaid] = useState<number>(Math.max(0, booking.advancePaid || 0));
  const [status, setStatus] = useState<BookingStatus>(booking.status || "Up Next");
  const [customRequests, setCustomRequests] = useState(booking.customRequests || "");
  const [isSaving, setIsSaving] = useState(false);

  const initialAutoTotal = Math.round((booking.finalRate || 0) * (booking.hours || 1));
  const [customTotalAmount, setCustomTotalAmount] = useState<number | null>(() =>
    typeof booking.totalAmount === "number" && booking.totalAmount !== initialAutoTotal
      ? Math.max(0, booking.totalAmount)
      : null
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, onClose]);

  const safeHours = Math.max(0.25, Math.min(24, hours));
  const safeRate = Math.max(0, hourlyRate);
  const autoTotalAmount = Math.round(safeRate * safeHours);
  const totalAmount = customTotalAmount !== null ? Math.max(0, customTotalAmount) : autoTotalAmount;
  const isCustomTotal = customTotalAmount !== null && customTotalAmount !== autoTotalAmount;
  const safeAdvancePaid = Math.max(0, advancePaid);
  const remainingAmount = Math.max(0, totalAmount - safeAdvancePaid);

  const handleStartTimeChange = (newStart: string) => {
    setStartTime(newStart);
    setHours(calculateDurationHours(newStart, endTime));
  };

  const handleEndTimeChange = (newEnd: string) => {
    setEndTime(newEnd);
    setHours(calculateDurationHours(startTime, newEnd));
  };

  const applyDurationToEndTime = (newHours: number) => {
    const clamped = Math.max(0.25, Math.min(24, newHours));
    setHours(clamped);
    const startM = timeToMinutes(startTime);
    setEndTime(minutesToTime(startM + Math.round(clamped * 60)));
  };

  const handleSessionTypeSelect = (nextType: BookingType) => {
    const prevDefault = getDefaultRateForType(sessionType);
    setSessionType(nextType);
    if (hourlyRate === prevDefault) {
      setHourlyRate(getDefaultRateForType(nextType));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || isSaving) return;

    setIsSaving(true);
    try {
      const updatedTimeSlot = `${formatTime12(startTime)} - ${formatTime12(endTime)}`;
      const updates: Partial<Booking> = {
        clientName: clientName.trim().slice(0, 150),
        phoneNumber: phoneNumber.trim().slice(0, 30),
        date: date.slice(0, 30),
        timeSlot: updatedTimeSlot.slice(0, 60),
        type: sessionType,
        defaultRate: safeRate,
        overrideRate: null,
        finalRate: safeRate,
        hours: safeHours,
        totalAmount,
        advancePaid: safeAdvancePaid,
        status,
        customRequests: customRequests.trim().slice(0, 1000)
      };

      if (status === "Live Now" && !booking.startedAt) {
        updates.startedAt = new Date().toISOString();
      }

      await onSave(booking.id, updates);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const statusOptions: BookingStatus[] = ["Up Next", "Live Now", "Completed", "Cancelled"];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 dark:bg-black/70 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
          onClose();
        }
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-xl shadow-2xl max-h-[92vh] overflow-y-auto text-left">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-8 w-8 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0">
              <Pencil className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">Edit Booking Details</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Update client info, timing, rate, status, or advance payment
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition-colors shrink-0"
            aria-label="Close edit modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Client Name & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Client / Band Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={150}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Band or Artist name"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm input-interactive focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                <span>Phone Number</span>
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
                <input
                  type="tel"
                  maxLength={30}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl text-sm input-interactive focus:outline-none font-mono"
                />
              </div>
            </div>
          </div>

          {/* Session Date & Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Session Date <span className="text-rose-500">*</span>
              </label>
              <CalendarPicker value={date} onChange={setDate} />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Session Mode
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {(["Jam", "Karaoke", "Recording"] as BookingType[]).map((type) => {
                  const isActive = sessionType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleSessionTypeSelect(type)}
                      className={`py-2 px-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 min-w-0 ${
                        isActive
                          ? type === "Jam"
                            ? "bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm ring-1 ring-teal-200 dark:ring-teal-700"
                            : type === "Karaoke"
                            ? "bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 shadow-sm ring-1 ring-amber-200 dark:ring-amber-700"
                            : "bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm ring-1 ring-indigo-200 dark:ring-indigo-700"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {type === "Jam" && (
                        <Music className={`h-3.5 w-3.5 shrink-0 ${isActive ? "text-teal-600 dark:text-teal-400" : "text-slate-400"}`} />
                      )}
                      {type === "Karaoke" && (
                        <Mic2 className={`h-3.5 w-3.5 shrink-0 ${isActive ? "text-amber-600 dark:text-amber-400" : "text-slate-400"}`} />
                      )}
                      {type === "Recording" && (
                        <FileAudio className={`h-3.5 w-3.5 shrink-0 ${isActive ? "text-indigo-600 dark:text-indigo-400" : "text-slate-400"}`} />
                      )}
                      <span className="truncate">{type}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Time Slot & Duration */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Time Slot &amp; Duration <span className="text-rose-500">*</span>
            </label>
            <TimeSlotPicker
              startTime={startTime}
              endTime={endTime}
              hours={safeHours}
              onStartTimeChange={handleStartTimeChange}
              onEndTimeChange={handleEndTimeChange}
              onApplyDuration={applyDurationToEndTime}
            />
          </div>

          {/* Hourly Rate & Advance Paid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
            <div className="space-y-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Hourly Rate (₹/hr)
                </label>
                <div className="relative">
                  <IndianRupee className="absolute left-3 top-2.5 h-4 w-4 text-teal-600 dark:text-teal-400 pointer-events-none" />
                  <input
                    type="number"
                    min={0}
                    step={25}
                    value={hourlyRate === 0 ? "" : hourlyRate}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setHourlyRate(isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    className="w-full pl-8 pr-11 py-2 rounded-xl text-sm font-mono font-bold input-interactive focus:outline-none tabular-nums"
                    placeholder="Price"
                  />
                  <span className="absolute right-3 top-2.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 pointer-events-none">
                    ₹/hr
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {[300, 350, 400, 500, 600, 800].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setHourlyRate(amt)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold border cursor-pointer transition-colors ${
                      hourlyRate === amt
                        ? "bg-teal-600 dark:bg-teal-500 border-teal-600 dark:border-teal-500 text-white dark:text-slate-950 shadow-xs"
                        : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-600"
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Advance Paid (₹)
                  </label>
                  {safeAdvancePaid > 0 && (
                    <button
                      type="button"
                      onClick={() => setAdvancePaid(0)}
                      className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="relative">
                  <IndianRupee className="absolute left-3 top-2.5 h-4 w-4 text-emerald-600 dark:text-emerald-400 pointer-events-none" />
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={advancePaid === 0 ? "" : advancePaid}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setAdvancePaid(isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    className="w-full pl-8 pr-16 py-2 rounded-xl text-sm font-mono font-bold input-interactive focus:outline-none tabular-nums"
                    placeholder="0 (Optional)"
                  />
                  <span className="absolute right-3 top-2.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-medium pointer-events-none">
                    Advance
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] font-mono tabular-nums">
                <span className="font-sans text-slate-500 dark:text-slate-400 font-medium">Remaining to collect</span>
                <span
                  className={`font-bold ${
                    remainingAmount === 0 && totalAmount > 0
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-slate-800 dark:text-slate-100"
                  }`}
                >
                  ₹{remainingAmount.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Booking Status */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Session Status
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {statusOptions.map((opt) => {
                const isActive = status === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setStatus(opt)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? opt === "Live Now"
                          ? "bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs ring-1 ring-rose-200 dark:ring-rose-800"
                          : opt === "Completed"
                          ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs ring-1 ring-emerald-200 dark:ring-emerald-800"
                          : opt === "Cancelled"
                          ? "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 shadow-xs ring-1 ring-slate-300 dark:ring-slate-600"
                          : "bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 shadow-xs ring-1 ring-amber-200 dark:ring-amber-800"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Special Requests / Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Special Requests / Notes
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={customRequests}
              onChange={(e) => setCustomRequests(e.target.value)}
              placeholder="Optional gear notes, client requests, or payment memo..."
              className="w-full px-3.5 py-2 rounded-xl text-xs sm:text-sm input-interactive focus:outline-none resize-none"
            />
          </div>

          {/* Live Payment Summary Box with Optional Final Amount Override */}
          <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <label
                  htmlFor="edit-final-amount"
                  className="text-slate-700 dark:text-slate-200 font-semibold block"
                >
                  Final Amount (₹)
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {isCustomTotal
                    ? `Booking calc: ₹${autoTotalAmount.toLocaleString()} (${safeHours}h @ ₹${safeRate}/hr)`
                    : `Auto: ${safeHours}h @ ₹${safeRate}/hr`}
                </span>
                {isCustomTotal && (
                  <button
                    type="button"
                    onClick={() => setCustomTotalAmount(null)}
                    className="ml-2 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Reset to auto
                  </button>
                )}
              </div>

              <div className="relative w-32 shrink-0">
                <IndianRupee className="absolute left-2.5 top-2 h-3.5 w-3.5 text-teal-600 dark:text-teal-400 pointer-events-none" />
                <input
                  id="edit-final-amount"
                  type="number"
                  min={0}
                  step={50}
                  value={totalAmount}
                  onChange={(e) => {
                    if (e.target.value === "") {
                      setCustomTotalAmount(0);
                      return;
                    }
                    const val = parseInt(e.target.value, 10);
                    if (isNaN(val)) return;
                    const clamped = Math.max(0, val);
                    setCustomTotalAmount(clamped === autoTotalAmount ? null : clamped);
                  }}
                  className="w-full pl-7 pr-2.5 py-1.5 rounded-lg text-sm font-mono font-bold text-right bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 tabular-nums"
                  title="Edit final amount paid or leave as calculated from booking"
                />
              </div>
            </div>

            <div className="flex justify-between items-baseline pt-1 border-t border-teal-200/60 dark:border-teal-800/60">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Advance Paid</span>
              <span
                className={`font-mono font-bold text-sm tabular-nums ${
                  safeAdvancePaid > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {safeAdvancePaid > 0 ? `- ₹${safeAdvancePaid.toLocaleString()}` : "₹0"}
              </span>
            </div>
            <div className="flex justify-between items-baseline pt-1.5 border-t border-teal-200/80 dark:border-teal-800/80">
              <span className="text-slate-800 dark:text-slate-100 font-bold">Remaining to Collect</span>
              <span className="font-mono font-extrabold text-teal-800 dark:text-teal-300 text-base tabular-nums">
                ₹{remainingAmount.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !clientName.trim()}
              className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors shadow-sm"
            >
              {isSaving ? (
                <>
                  <div className="h-3.5 w-3.5 border-2 border-white dark:border-slate-950 border-t-transparent rounded-full animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

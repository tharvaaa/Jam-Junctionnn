/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, FormEvent } from "react";
import { Booking, BookingStatus, BookingType } from "../types";
import { 
  Plus, Music, Calendar, IndianRupee, 
  Check, Mic2, FileAudio, Minus, Clock, Phone, Radio, Play, Mail, X
} from "lucide-react";
import CalendarPicker from "./CalendarPicker";
import LiveCountdown from "./LiveCountdown";
import { ALLOWED_ADMIN_EMAILS } from "../firebase";

export interface BookingSyncOptions {
  sendGmail: boolean;
  addCalendar: boolean;
}

interface BookingEntryProps {
  onAddBooking: (booking: Booking, syncOptions: BookingSyncOptions) => Promise<void>;
  onNavigateTab?: (tab: "entry" | "schedule" | "revenue" | "timeline" | "notes") => void;
  bookings?: Booking[];
  onUpdateBookingStatus?: (id: string, newStatus: BookingStatus, updates?: Partial<Booking>) => void;
  onUpdateBooking?: (id: string, updates: Partial<Booking>) => void;
  hasWorkspaceToken?: boolean;
}

const HOURS_12 = ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"];
const MINUTES_LIST = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];

function to12Hour(time24: string): { hour12: string; minute: string; period: "AM" | "PM" } {
  const [hStr, mStr] = time24.split(":");
  const h24 = parseInt(hStr || "0", 10);
  const minute = MINUTES_LIST.includes(mStr) ? mStr : String(parseInt(mStr || "0", 10)).padStart(2, "0");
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

function formatTime12(time24: string): string {
  const { hour12, minute, period } = to12Hour(time24);
  return `${hour12}:${minute} ${period}`;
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

function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function BookingEntry({ 
  onAddBooking, 
  onNavigateTab,
  bookings = [],
  onUpdateBookingStatus,
  onUpdateBooking,
  hasWorkspaceToken = false
}: BookingEntryProps) {
  const todayISO = getTodayISO();

  // Booking Form State
  const [clientName, setClientName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [date, setDate] = useState(todayISO);

  // 24-hour Start & End Time state synced with Duration (hours)
  const [startTime, setStartTime] = useState<string>("14:00");
  const [endTime, setEndTime] = useState<string>("16:00");
  const [hours, setHours] = useState<number>(2);

  const [sessionType, setSessionType] = useState<BookingType>("Jam");
  const [hourlyRate, setHourlyRate] = useState<number>(350);

  // Confirmation dialog state before sending Gmail & creating Calendar event
  const [pendingBooking, setPendingBooking] = useState<Booking | null>(null);
  const [sendGmail, setSendGmail] = useState(true);
  const [addCalendar, setAddCalendar] = useState(true);

  // Submission feedback states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [lastLoggedBooking, setLastLoggedBooking] = useState<{
    id: string;
    name: string;
    amount: number;
    hours: number;
    date: string;
    timeSlot: string;
  } | null>(null);

  const finalRate = hourlyRate;
  const totalAmount = Math.round(finalRate * hours);
  const durationPresets = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5];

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

  const handleStepDuration = (delta: number) => {
    const next = Math.round((hours + delta) * 2) / 2;
    applyDurationToEndTime(Math.max(0.5, Math.min(24, next)));
  };

  const handleSessionTypeSelect = (type: BookingType) => {
    setSessionType(type);
    if (type === "Jam") setHourlyRate(350);
    else if (type === "Karaoke") setHourlyRate(400);
    else if (type === "Recording") setHourlyRate(600);
  };

  // Step 1: Prepare booking and open explicit user confirmation modal
  const handlePrepareBooking = (e: FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;

    const trimmedName = clientName.trim();
    const trimmedPhone = phoneNumber.trim();
    const bookingId = "b_" + Date.now() + "_" + Math.random().toString(36).substring(2, 8);
    const timeSlotStr = `${formatTime12(startTime)} - ${formatTime12(endTime)}`;

    const candidate: Booking = {
      id: bookingId,
      clientName: trimmedName,
      ...(trimmedPhone ? { phoneNumber: trimmedPhone } : {}),
      date,
      timeSlot: timeSlotStr,
      type: sessionType,
      defaultRate: finalRate,
      overrideRate: null,
      finalRate,
      hours,
      totalAmount,
      status: "Up Next",
      equipment: [],
      customRequests: "",
      reminderSent: true,
      createdAt: new Date().toISOString()
    };

    setPendingBooking(candidate);
  };

  // Step 2: Execute booking save + Gmail & Google Calendar dispatch after explicit confirmation
  const handleConfirmAndDispatch = async () => {
    if (!pendingBooking || isSubmitting) return;
    setIsSubmitting(true);

    try {
      await onAddBooking(pendingBooking, { sendGmail, addCalendar });

      setSubmitSuccess(true);
      setLastLoggedBooking({
        id: pendingBooking.id,
        name: pendingBooking.clientName,
        amount: pendingBooking.totalAmount,
        hours: pendingBooking.hours,
        date: pendingBooking.date,
        timeSlot: pendingBooking.timeSlot
      });

      setPendingBooking(null);
      setClientName("");
      setPhoneNumber("");

      setTimeout(() => {
        setSubmitSuccess(false);
      }, 6000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const ongoingBookings = bookings.filter((b) => b.status === "Live Now");

  const statusPriority: Record<BookingStatus, number> = {
    "Live Now": 0,
    "Up Next": 1,
    "Completed": 2,
    "Cancelled": 3
  };

  const todaysBookings = [...bookings]
    .filter((b) => b.date === todayISO)
    .sort((a, b) => {
      const pDiff = statusPriority[a.status] - statusPriority[b.status];
      if (pDiff !== 0) return pDiff;
      return (a.timeSlot || "").localeCompare(b.timeSlot || "");
    });

  const start12 = to12Hour(startTime);
  const end12 = to12Hour(endTime);

  return (
    <div className="max-w-7xl mx-auto relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start">
      
      {/* CONFIRMATION MODAL FOR BOOKING + GMAIL & GOOGLE CALENDAR DISPATCH */}
      {pendingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#14141E] border border-purple-500/40 rounded-2xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Check className="h-4 w-4 text-purple-400" />
                <span>Confirm Booking &amp; Send Alerts</span>
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setPendingBooking(null)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Booking Summary */}
            <div className="p-3.5 rounded-xl bg-black/50 border border-white/10 space-y-1.5 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-gray-400">Band / Client:</span>
                <span className="text-white font-bold">{pendingBooking.clientName}</span>
              </div>
              {pendingBooking.phoneNumber && (
                <div className="flex justify-between">
                  <span className="text-gray-400">Phone:</span>
                  <span className="text-emerald-300 font-bold">{pendingBooking.phoneNumber}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-gray-400">Date &amp; Time:</span>
                <span className="text-purple-300 font-bold">
                  {pendingBooking.date} • {pendingBooking.timeSlot}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Session:</span>
                <span className="text-white">
                  {pendingBooking.type} ({pendingBooking.hours}h @ ₹{pendingBooking.finalRate}/hr)
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-white/10">
                <span className="text-gray-300 font-bold">Total Bill:</span>
                <span className="text-emerald-300 font-black text-sm">
                  ₹{pendingBooking.totalAmount.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Workspace Actions Selection */}
            <div className="space-y-2 text-xs">
              <p className="text-[11px] font-mono uppercase tracking-wider text-gray-400">
                Notify authorized studio accounts ({ALLOWED_ADMIN_EMAILS.join(", ")}):
              </p>

              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer hover:border-purple-500/40">
                <input
                  type="checkbox"
                  checked={sendGmail}
                  onChange={(e) => setSendGmail(e.target.checked)}
                  className="mt-0.5 rounded bg-black/60 border-white/20 text-purple-600 cursor-pointer"
                />
                <div className="flex-1">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-purple-400" />
                    Send booking email via Gmail
                  </span>
                  <span className="text-[11px] text-gray-400 block mt-0.5">
                    Emails booking receipt to both authorized Gmail addresses.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer hover:border-purple-500/40">
                <input
                  type="checkbox"
                  checked={addCalendar}
                  onChange={(e) => setAddCalendar(e.target.checked)}
                  className="mt-0.5 rounded bg-black/60 border-white/20 text-purple-600 cursor-pointer"
                />
                <div className="flex-1">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                    Add event to Google Calendar
                  </span>
                  <span className="text-[11px] text-gray-400 block mt-0.5">
                    Creates a calendar event for {pendingBooking.timeSlot} and invites both Gmail accounts.
                  </span>
                </div>
              </label>

              {!hasWorkspaceToken && (sendGmail || addCalendar) && (
                <p className="text-[11px] font-mono text-amber-300/90 bg-amber-950/30 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                  Gmail/Calendar not connected yet — confirming will prompt Google permission, or uncheck above to save booking only.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/10">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setPendingBooking(null)}
                className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmAndDispatch}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-purple-600 via-pink-600 to-indigo-600 hover:opacity-95 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <div className="h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Saving &amp; Syncing...</span>
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Confirm &amp; Send</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEFT COLUMN: COMPACT BOOKING DETAILS FORM */}
      <div className="lg:col-span-7 glass-panel rounded-2xl p-3.5 sm:p-5 relative overflow-visible transition-all duration-300">
        
        {/* Compact Header */}
        <div className="flex items-center justify-between pb-3 mb-3.5 border-b border-white/5">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 rounded-xl flex items-center justify-center border border-purple-500/30">
              <Plus className="h-4 w-4 text-purple-400" />
            </div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-white">
              <span>Booking Details</span>
            </h2>
          </div>

          {submitSuccess && lastLoggedBooking && (
            <span className="text-[11px] font-mono text-emerald-300 bg-emerald-950/50 border border-emerald-500/40 px-2.5 py-1 rounded-lg flex items-center gap-1.5 animate-fadeIn">
              <Check className="h-3 w-3 text-emerald-400" />
              <span>Confirmed: {lastLoggedBooking.name}</span>
            </span>
          )}
        </div>

        <form onSubmit={handlePrepareBooking} className="space-y-3.5">
          
          {/* ROW 1: BAND NAME + PHONE NUMBER */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
                Client / Band Name *
              </label>
              <input
                type="text"
                required
                placeholder="Band or Artist name"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 rounded-xl text-sm sm:text-xs text-white border input-interactive placeholder-gray-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono flex items-center gap-1">
                <Phone className="h-3 w-3 text-purple-400" />
                <span>Phone Number</span>
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-3 sm:top-2.5 h-3.5 w-3.5 text-purple-400 pointer-events-none" />
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full pl-8 pr-3 py-2.5 sm:py-2 rounded-xl text-sm sm:text-xs text-white border input-interactive placeholder-gray-600 focus:outline-none font-mono"
                />
              </div>
            </div>
          </div>

          {/* ROW 2: CALENDAR DATE PICKER + SESSION MODE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
                Date *
              </label>
              <CalendarPicker value={date} onChange={setDate} />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
                Session Mode
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["Jam", "Karaoke", "Recording"] as BookingType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleSessionTypeSelect(type)}
                    className={`py-2 px-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 border ${
                      sessionType === type
                        ? type === "Jam"
                          ? "bg-purple-600/30 border-purple-500 text-white"
                          : type === "Karaoke"
                          ? "bg-pink-600/30 border-pink-500 text-white"
                          : "bg-teal-600/30 border-teal-500 text-white"
                        : "bg-black/30 border-white/10 text-gray-400 hover:text-white"
                    }`}
                  >
                    {type === "Jam" && <Music className="h-3 w-3 text-purple-400 shrink-0" />}
                    {type === "Karaoke" && <Mic2 className="h-3 w-3 text-pink-400 shrink-0" />}
                    {type === "Recording" && <FileAudio className="h-3 w-3 text-teal-400 shrink-0" />}
                    <span>{type}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ROW 3: NORMAL 12-HOUR START / END TIME & DURATION */}
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                <Clock className="h-3 w-3 text-purple-400" />
                <span>Time Slot &amp; Duration</span>
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepDuration(-0.5)}
                  disabled={hours <= 0.5}
                  className="h-7 w-7 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white flex items-center justify-center cursor-pointer disabled:opacity-30"
                  title="Decrease 0.5h"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <div className="relative">
                  <input
                    type="number"
                    step="0.5"
                    min="0.25"
                    max="24"
                    value={hours}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!isNaN(val) && val > 0) {
                        applyDurationToEndTime(Math.min(24, val));
                      }
                    }}
                    className="w-20 text-center py-1 px-1.5 bg-black/60 border border-purple-500/40 rounded-lg text-xs font-mono font-bold text-white focus:outline-none"
                  />
                  <span className="absolute right-1.5 top-1 text-[9px] font-mono text-gray-400 pointer-events-none">h</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleStepDuration(0.5)}
                  disabled={hours >= 24}
                  className="h-7 w-7 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white flex items-center justify-center cursor-pointer disabled:opacity-30"
                  title="Increase 0.5h"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Start Time */}
              <div className="flex items-center gap-1.5 bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 font-mono">
                <span className="text-[10px] uppercase text-gray-400 shrink-0 mr-0.5">Start</span>
                <select
                  aria-label="Start Hour"
                  value={start12.hour12}
                  onChange={(e) =>
                    handleStartTimeChange(to24Hour(e.target.value, start12.minute, start12.period))
                  }
                  className="flex-1 min-w-0 bg-[#161622] border border-purple-500/30 rounded px-1.5 py-1.5 sm:py-1 text-sm sm:text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  {HOURS_12.map((h) => (
                    <option key={`sh-${h}`} value={h}>{h}</option>
                  ))}
                </select>
                <span className="text-gray-400 font-bold text-xs">:</span>
                <select
                  aria-label="Start Minute"
                  value={start12.minute}
                  onChange={(e) =>
                    handleStartTimeChange(to24Hour(start12.hour12, e.target.value, start12.period))
                  }
                  className="flex-1 min-w-0 bg-[#161622] border border-purple-500/30 rounded px-1.5 py-1.5 sm:py-1 text-sm sm:text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  {MINUTES_LIST.map((m) => (
                    <option key={`sm-${m}`} value={m}>{m}</option>
                  ))}
                </select>
                <select
                  aria-label="Start AM or PM"
                  value={start12.period}
                  onChange={(e) =>
                    handleStartTimeChange(
                      to24Hour(start12.hour12, start12.minute, e.target.value as "AM" | "PM")
                    )
                  }
                  className="bg-[#161622] border border-purple-500/30 rounded px-1.5 py-1.5 sm:py-1 text-sm sm:text-xs font-bold text-purple-300 focus:outline-none cursor-pointer shrink-0"
                >
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>

              {/* End Time */}
              <div className="flex items-center gap-1.5 bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 font-mono">
                <span className="text-[10px] uppercase text-gray-400 shrink-0 mr-0.5">End</span>
                <select
                  aria-label="End Hour"
                  value={end12.hour12}
                  onChange={(e) =>
                    handleEndTimeChange(to24Hour(e.target.value, end12.minute, end12.period))
                  }
                  className="flex-1 min-w-0 bg-[#161622] border border-purple-500/30 rounded px-1.5 py-1.5 sm:py-1 text-sm sm:text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  {HOURS_12.map((h) => (
                    <option key={`eh-${h}`} value={h}>{h}</option>
                  ))}
                </select>
                <span className="text-gray-400 font-bold text-xs">:</span>
                <select
                  aria-label="End Minute"
                  value={end12.minute}
                  onChange={(e) =>
                    handleEndTimeChange(to24Hour(end12.hour12, e.target.value, end12.period))
                  }
                  className="flex-1 min-w-0 bg-[#161622] border border-purple-500/30 rounded px-1.5 py-1.5 sm:py-1 text-sm sm:text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  {MINUTES_LIST.map((m) => (
                    <option key={`em-${m}`} value={m}>{m}</option>
                  ))}
                </select>
                <select
                  aria-label="End AM or PM"
                  value={end12.period}
                  onChange={(e) =>
                    handleEndTimeChange(
                      to24Hour(end12.hour12, end12.minute, e.target.value as "AM" | "PM")
                    )
                  }
                  className="bg-[#161622] border border-purple-500/30 rounded px-1.5 py-1.5 sm:py-1 text-sm sm:text-xs font-bold text-purple-300 focus:outline-none cursor-pointer shrink-0"
                >
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {durationPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyDurationToEndTime(preset)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all cursor-pointer border ${
                    hours === preset
                      ? "bg-purple-600 border-purple-500 text-white"
                      : "bg-black/30 border-white/5 text-gray-400 hover:text-white"
                  }`}
                >
                  {preset}h
                </button>
              ))}
              <span className="ml-auto text-[10px] font-mono text-purple-300">
                {formatTime12(startTime)} – {formatTime12(endTime)}
              </span>
            </div>
          </div>

          {/* ROW 4: HOURLY RATE + PRESETS */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between">
            <div className="sm:w-44 shrink-0">
              <label className="block text-[10px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
                Hourly Rate (₹/hr)
              </label>
              <div className="relative">
                <IndianRupee className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-purple-400 pointer-events-none" />
                <input
                  type="number"
                  min={0}
                  step={25}
                  value={hourlyRate === 0 ? "" : hourlyRate}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setHourlyRate(isNaN(val) ? 0 : Math.max(0, val));
                  }}
                  className="w-full pl-8 pr-10 py-1.5 rounded-xl text-xs text-white font-mono font-bold border input-interactive bg-black/50 focus:outline-none"
                  placeholder="Price"
                />
                <span className="absolute right-2.5 top-2 text-[10px] font-mono text-gray-400 pointer-events-none">₹/hr</span>
              </div>
            </div>

            <div className="flex items-center gap-1 flex-wrap sm:pt-4">
              {[300, 350, 400, 500, 600, 800].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setHourlyRate(amt)}
                  className={`px-2 py-1 rounded text-[10px] font-mono font-bold border cursor-pointer transition-all ${
                    hourlyRate === amt
                      ? "bg-purple-600 border-purple-500 text-white"
                      : "bg-white/5 border-white/10 text-gray-400 hover:text-white"
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          </div>

          {/* ROW 5: TOTAL BILL & COMPACT CONFIRM BOOKING BUTTON */}
          <div className="p-3.5 rounded-xl bg-gradient-to-r from-purple-950/30 via-indigo-950/20 to-black/40 border border-purple-500/30 flex items-center justify-between gap-3">
            <div className="text-left">
              <span className="text-[10px] uppercase tracking-wider text-gray-400 font-mono block">
                Total ({hours}h @ ₹{finalRate}/hr)
              </span>
              <span className="text-xl sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-300 via-pink-300 to-indigo-300 font-mono">
                ₹{totalAmount.toLocaleString()}
              </span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="cursor-pointer bg-gradient-to-r from-purple-600 via-pink-600 to-indigo-600 hover:opacity-95 text-white text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-lg shadow-lg shadow-purple-600/25 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Confirm Booking</span>
            </button>
          </div>

        </form>
      </div>

      {/* RIGHT COLUMN: ONGOING SESSION TIMER + TODAY'S SCHEDULE (VISIBLE WITHOUT SCROLLING) */}
      <div className="lg:col-span-5 space-y-4">
        
        {/* 1. ONGOING LIVE SESSION TIMER */}
        <div className="glass-panel rounded-2xl p-4 border border-rose-500/30 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                {ongoingBookings.length > 0 && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                )}
                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${ongoingBookings.length > 0 ? "bg-rose-500" : "bg-gray-500"}`}></span>
              </span>
              <h3 className="text-xs font-black uppercase tracking-wider text-white font-mono flex items-center gap-1.5">
                <Radio className={`h-3.5 w-3.5 ${ongoingBookings.length > 0 ? "text-rose-400 animate-pulse" : "text-gray-400"}`} />
                <span>Session Timer ({ongoingBookings.length})</span>
              </h3>
            </div>
          </div>

          {ongoingBookings.length === 0 ? (
            <div className="p-3 rounded-xl bg-black/40 border border-white/5 text-[11px] font-mono text-gray-400">
              No live session running right now. Start a session below to view the countdown timer.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-0.5">
              {ongoingBookings.map((b) => (
                <div key={`live-timer-${b.id}`} className="rounded-xl p-3 border border-rose-500/40 bg-rose-950/20 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[9px] font-mono font-bold bg-rose-500/20 text-rose-300 px-1.5 py-0.5 rounded border border-rose-500/30 uppercase shrink-0">
                        {b.type}
                      </span>
                      <h4 className="text-sm font-black text-white uppercase truncate">
                        {b.clientName}
                      </h4>
                    </div>
                    {b.phoneNumber ? (
                      <a
                        href={`tel:${b.phoneNumber}`}
                        className="text-[11px] font-mono font-bold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1 bg-black/50 px-2 py-0.5 rounded-lg border border-emerald-500/40 shrink-0"
                      >
                        <Phone className="h-3 w-3 text-emerald-400" />
                        <span>{b.phoneNumber}</span>
                      </a>
                    ) : (
                      <span className="text-[10px] font-mono text-gray-500">No phone</span>
                    )}
                  </div>

                  <LiveCountdown
                    booking={b}
                    compact
                    onUpdateBookingStatus={onUpdateBookingStatus}
                    onUpdateBooking={onUpdateBooking}
                  />

                  {onUpdateBookingStatus && (
                    <div className="flex items-center justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onUpdateBookingStatus(b.id, "Completed")}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold font-mono uppercase cursor-pointer flex items-center gap-1"
                      >
                        <Check className="h-3 w-3" />
                        <span>Complete</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. TODAY'S SCHEDULE */}
        <div className="glass-panel rounded-2xl p-4 border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-white font-mono flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-purple-400" />
              <span>Today&apos;s Schedule ({todaysBookings.length})</span>
            </h3>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab("schedule")}
                className="text-[10px] font-mono font-bold text-purple-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 px-2 py-0.5 rounded cursor-pointer"
              >
                Full Schedule →
              </button>
            )}
          </div>

          {todaysBookings.length === 0 ? (
            <div className="p-3 rounded-xl bg-black/40 border border-white/5 text-[11px] font-mono text-gray-400">
              No sessions scheduled for today ({todayISO}).
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
              {todaysBookings.map((b) => {
                const statusBadge =
                  b.status === "Live Now"
                    ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                    : b.status === "Up Next"
                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                    : b.status === "Completed"
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : "bg-gray-500/20 text-gray-400 border-gray-500/30";

                return (
                  <div
                    key={`today-${b.id}`}
                    className="p-2.5 rounded-xl bg-black/40 border border-white/5 hover:border-purple-500/30 transition-all flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black text-white uppercase truncate">
                          {b.clientName}
                        </span>
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase ${statusBadge}`}>
                          {b.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] font-mono text-gray-400 flex-wrap">
                        <span className="text-purple-300 font-bold">{b.timeSlot}</span>
                        <span>•</span>
                        <span>{b.type} ({b.hours}h)</span>
                        <span>•</span>
                        <span className="text-emerald-300 font-bold">₹{b.totalAmount}</span>
                        {b.phoneNumber && (
                          <>
                            <span>•</span>
                            <a href={`tel:${b.phoneNumber}`} className="text-emerald-300 hover:underline">
                              {b.phoneNumber}
                            </a>
                          </>
                        )}
                      </div>
                    </div>

                    {onUpdateBookingStatus && b.status === "Up Next" && (
                      <button
                        type="button"
                        onClick={() => onUpdateBookingStatus(b.id, "Live Now")}
                        className="px-2 py-1 rounded-lg bg-purple-600/25 hover:bg-purple-600 border border-purple-500/40 text-purple-200 hover:text-white text-[10px] font-bold font-mono uppercase cursor-pointer shrink-0 flex items-center gap-1 transition-all"
                        title="Start live session"
                      >
                        <Play className="h-2.5 w-2.5" />
                        <span>Live</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>

    </div>
  );
}

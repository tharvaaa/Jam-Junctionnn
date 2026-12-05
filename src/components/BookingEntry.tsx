/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, FormEvent } from "react";
import { Booking, BookingStatus, BookingType } from "../types";
import {
  Plus,
  Music,
  Calendar,
  IndianRupee,
  Check,
  Mic2,
  FileAudio,
  Phone,
  Radio,
  Play,
  Mail,
  X,
  Pencil,
  Upload
} from "lucide-react";
import CalendarPicker from "./CalendarPicker";
import TimeSlotPicker, { formatTime12 } from "./TimeSlotPicker";
import LiveCountdown from "./LiveCountdown";
import EditBookingModal from "./EditBookingModal";
import { ALLOWED_ADMIN_EMAILS } from "../firebase";
import { getStartTimeSortKey } from "../services/bookingImportParser";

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
  onOpenImport?: () => void;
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
  hasWorkspaceToken = false,
  onOpenImport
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
  const [advancePaid, setAdvancePaid] = useState<number>(0);

  // Confirmation dialog state before sending Gmail & creating Calendar event
  const [pendingBooking, setPendingBooking] = useState<Booking | null>(null);
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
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
      advancePaid: safeAdvancePaid,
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
      setAdvancePaid(0);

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
    Completed: 2,
    Cancelled: 3
  };

  const todaysBookings = [...bookings]
    .filter((b) => b.date === todayISO)
    .sort((a, b) => {
      const pDiff = statusPriority[a.status] - statusPriority[b.status];
      if (pDiff !== 0) return pDiff;
      return getStartTimeSortKey(a.timeSlot) - getStartTimeSortKey(b.timeSlot);
    });

  return (
    <div className="w-full relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
      {editingBooking && onUpdateBooking && (
        <EditBookingModal
          booking={editingBooking}
          onSave={onUpdateBooking}
          onClose={() => setEditingBooking(null)}
        />
      )}

      {/* CONFIRMATION MODAL FOR BOOKING + GMAIL & GOOGLE CALENDAR DISPATCH */}
      {pendingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 dark:bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 flex items-center justify-center">
                  <Check className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                </span>
                <span>Confirm Booking &amp; Send Alerts</span>
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setPendingBooking(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Booking Summary */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Band / Client</span>
                <span className="text-slate-900 dark:text-white font-bold text-right">{pendingBooking.clientName}</span>
              </div>
              {pendingBooking.phoneNumber && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Phone</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-mono font-semibold">{pendingBooking.phoneNumber}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Date &amp; Time</span>
                <span className="text-teal-700 dark:text-teal-400 font-mono font-semibold text-right">
                  {pendingBooking.date} &bull; {pendingBooking.timeSlot}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Session</span>
                <span className="text-slate-800 dark:text-slate-200 font-medium text-right">
                  {pendingBooking.type} ({pendingBooking.hours}h @ ₹{pendingBooking.finalRate}/hr)
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-600 dark:text-slate-300 font-semibold">Total Amount</span>
                  <span className="text-slate-900 dark:text-white font-mono font-bold text-sm tabular-nums">
                    ₹{pendingBooking.totalAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">Advance Paid</span>
                  <span
                    className={`font-mono font-bold text-sm tabular-nums ${
                      (pendingBooking.advancePaid || 0) > 0
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {(pendingBooking.advancePaid || 0) > 0
                      ? `- ₹${(pendingBooking.advancePaid || 0).toLocaleString()}`
                      : "₹0 (None)"}
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-1.5 border-t border-slate-200/80 dark:border-slate-700">
                  <span className="text-slate-800 dark:text-slate-100 font-bold">Remaining to Collect</span>
                  <span className="text-teal-700 dark:text-teal-300 font-mono font-extrabold text-base tabular-nums">
                    ₹{Math.max(0, pendingBooking.totalAmount - (pendingBooking.advancePaid || 0)).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Workspace Actions Selection */}
            <div className="space-y-2.5 text-xs">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-relaxed">
                Notify authorized studio accounts ({ALLOWED_ADMIN_EMAILS.join(", ")}):
              </p>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-teal-300 dark:hover:border-teal-700 hover:bg-teal-50/30 dark:hover:bg-teal-950/40 transition-colors">
                <input
                  type="checkbox"
                  checked={sendGmail}
                  onChange={(e) => setSendGmail(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer accent-teal-600"
                />
                <div className="flex-1">
                  <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    Send booking email via Gmail
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                    Emails booking receipt to all authorized studio email addresses.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-teal-300 dark:hover:border-teal-700 hover:bg-teal-50/30 dark:hover:bg-teal-950/40 transition-colors">
                <input
                  type="checkbox"
                  checked={addCalendar}
                  onChange={(e) => setAddCalendar(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer accent-teal-600"
                />
                <div className="flex-1">
                  <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    Add event to Google Calendar
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                    Creates a calendar event for {pendingBooking.timeSlot} and invites all authorized accounts.
                  </span>
                </div>
              </label>

              {!hasWorkspaceToken && (sendGmail || addCalendar) && (
                <p className="text-[11px] text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 leading-relaxed">
                  Gmail/Calendar not connected yet — confirming will prompt Google permission, or uncheck above to save booking only.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setPendingBooking(null)}
                className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmAndDispatch}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors shadow-sm"
              >
                {isSubmitting ? (
                  <>
                    <div className="h-3.5 w-3.5 border-2 border-white dark:border-slate-950 border-t-transparent rounded-full animate-spin" />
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

      {/* LEFT COLUMN: BOOKING DETAILS FORM */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm relative overflow-visible transition-colors">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 bg-teal-50 dark:bg-teal-950/70 rounded-xl flex items-center justify-center border border-teal-200 dark:border-teal-800 shrink-0">
              <Plus className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Booking Details
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Log a studio session &amp; sync calendar alerts</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {submitSuccess && lastLoggedBooking && (
              <span className="text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-lg flex items-center gap-1.5 animate-fadeIn">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Confirmed: {lastLoggedBooking.name}</span>
              </span>
            )}
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-teal-50 dark:bg-slate-800 dark:hover:bg-teal-950/60 border border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-700 text-slate-700 dark:text-slate-200 hover:text-teal-800 dark:hover:text-teal-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                title="Import recovered bookings from WhatsApp messages, notes, or logs"
              >
                <Upload className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>Import Data</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handlePrepareBooking} className="space-y-4">
          {/* ROW 1: BAND NAME + PHONE NUMBER */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Client / Band Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Band or Artist name"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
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
                  placeholder="+91 98765 43210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl text-sm input-interactive focus:outline-none font-mono"
                />
              </div>
            </div>
          </div>

          {/* ROW 2: CALENDAR DATE PICKER + SESSION MODE */}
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

          {/* ROW 3: TIME SLOT & DURATION POPUP PICKER */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Time Slot &amp; Duration <span className="text-rose-500">*</span>
            </label>
            <TimeSlotPicker
              startTime={startTime}
              endTime={endTime}
              hours={hours}
              onStartTimeChange={handleStartTimeChange}
              onEndTimeChange={handleEndTimeChange}
              onApplyDuration={applyDurationToEndTime}
            />
          </div>

          {/* ROW 4: HOURLY RATE & MANUAL ADVANCE PAID */}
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

          {/* ROW 5: TOTAL BILL & CONFIRM BOOKING BUTTON */}
          <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-left space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                Total ({hours}h @ ₹{finalRate}/hr)
              </span>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums tracking-tight">
                  ₹{totalAmount.toLocaleString()}
                </span>
                {safeAdvancePaid > 0 && (
                  <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300 bg-white/90 dark:bg-slate-900/90 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md tabular-nums">
                    Adv ₹{safeAdvancePaid.toLocaleString()} &bull; Bal ₹{remainingAmount.toLocaleString()}
                  </span>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto cursor-pointer bg-teal-600 hover:bg-teal-700 active:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold px-5 py-2.5 rounded-xl shadow-sm transition-colors inline-flex items-center justify-center gap-2 shrink-0"
            >
              <Check className="h-4 w-4" />
              <span>Confirm Booking</span>
            </button>
          </div>
        </form>
      </div>

      {/* RIGHT COLUMN: ONGOING SESSION TIMER + TODAY'S SCHEDULE */}
      <div className="lg:col-span-5 space-y-4">
        {/* 1. ONGOING LIVE SESSION TIMER */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3 transition-colors">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {ongoingBookings.length > 0 ? (
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
                </span>
              ) : (
                <Radio className="h-4 w-4 text-slate-400 dark:text-slate-500" />
              )}
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <span>Session Timer</span>
                <span className="text-slate-500 dark:text-slate-400 font-mono">({ongoingBookings.length})</span>
              </h3>
            </div>
          </div>

          {ongoingBookings.length === 0 ? (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              No live session running right now. Start a session below to view the countdown timer.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
              {ongoingBookings.map((b) => (
                <div
                  key={`live-timer-${b.id}`}
                  className="rounded-xl p-3.5 border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/30 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] font-semibold bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 px-2 py-0.5 rounded-md border border-rose-200 dark:border-rose-800 uppercase shrink-0">
                        {b.type}
                      </span>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {b.clientName}
                      </h4>
                    </div>
                    {b.phoneNumber ? (
                      <a
                        href={`tel:${b.phoneNumber}`}
                        className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 inline-flex items-center gap-1 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800 shrink-0"
                      >
                        <Phone className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        <span>{b.phoneNumber}</span>
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">No phone</span>
                    )}
                  </div>

                  <LiveCountdown
                    booking={b}
                    compact
                    onUpdateBookingStatus={onUpdateBookingStatus}
                    onUpdateBooking={onUpdateBooking}
                  />

                  {(onUpdateBookingStatus || onUpdateBooking) && (
                    <div className="flex items-center justify-end gap-1.5 pt-1">
                      {onUpdateBooking && (
                        <button
                          type="button"
                          onClick={() => setEditingBooking(b)}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-teal-50 dark:bg-slate-900 dark:hover:bg-teal-950/70 border border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-700 text-slate-700 dark:text-slate-200 hover:text-teal-800 dark:hover:text-teal-300 text-xs font-semibold cursor-pointer flex items-center gap-1 transition-colors"
                          title="Edit booking details"
                        >
                          <Pencil className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                          <span>Edit</span>
                        </button>
                      )}
                      {onUpdateBookingStatus && (
                        <button
                          type="button"
                          onClick={() => onUpdateBookingStatus(b.id, "Completed")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer flex items-center gap-1 transition-colors"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Complete</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. TODAY'S SCHEDULE */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3 transition-colors">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span>Today&apos;s Schedule</span>
              <span className="text-slate-500 dark:text-slate-400 font-mono">({todaysBookings.length})</span>
            </h3>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab("schedule")}
                className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:text-teal-800 dark:hover:text-teal-200 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/70 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
              >
                Full Schedule →
              </button>
            )}
          </div>

          {todaysBookings.length === 0 ? (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
              No sessions scheduled for today ({todayISO}).
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
              {todaysBookings.map((b) => {
                const statusBadge =
                  b.status === "Live Now"
                    ? "bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                    : b.status === "Up Next"
                    ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                    : b.status === "Completed"
                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700";

                return (
                  <div
                    key={`today-${b.id}`}
                    className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-700 transition-colors flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {b.clientName}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${statusBadge}`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 flex-wrap font-mono tabular-nums">
                        <span className="text-teal-700 dark:text-teal-400 font-semibold">{b.timeSlot}</span>
                        <span className="text-slate-300 dark:text-slate-600">&bull;</span>
                        <span className="font-sans">
                          {b.type} ({b.hours}h)
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">&bull;</span>
                        <span className="text-slate-900 dark:text-white font-semibold">₹{b.totalAmount}</span>
                        {(b.advancePaid || 0) > 0 && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">&bull;</span>
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              Adv ₹{b.advancePaid}
                              {b.status !== "Completed" && b.status !== "Cancelled"
                                ? ` · Bal ₹${Math.max(0, b.totalAmount - (b.advancePaid || 0))}`
                                : ""}
                            </span>
                          </>
                        )}
                        {b.phoneNumber && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">&bull;</span>
                            <a href={`tel:${b.phoneNumber}`} className="text-emerald-700 dark:text-emerald-400 hover:underline">
                              {b.phoneNumber}
                            </a>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onUpdateBooking && (
                        <button
                          type="button"
                          onClick={() => setEditingBooking(b)}
                          className="p-1.5 rounded-lg bg-white hover:bg-teal-50 dark:bg-slate-900 dark:hover:bg-teal-950/70 border border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-700 text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer transition-colors"
                          title="Edit booking details"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {onUpdateBookingStatus && b.status === "Up Next" && (
                        <button
                          type="button"
                          onClick={() => onUpdateBookingStatus(b.id, "Live Now")}
                          className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-600 dark:bg-teal-950/70 dark:hover:bg-teal-500 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:text-white dark:hover:text-slate-950 text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1 transition-colors"
                          title="Start live session"
                        >
                          <Play className="h-3 w-3" />
                          <span>Live</span>
                        </button>
                      )}
                    </div>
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

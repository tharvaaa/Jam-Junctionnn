/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo } from "react";
import { Booking, BookingStatus, BookingType } from "../types";
import {
  Calendar,
  Search,
  Trash2,
  Check,
  Music,
  AlertCircle,
  Clock,
  Mic2,
  FileAudio,
  Filter,
  Sparkles,
  Layers,
  Phone,
  Radio,
  Pencil,
  Upload,
  X,
  RotateCcw
} from "lucide-react";
import LiveCountdown from "./LiveCountdown";
import EditBookingModal from "./EditBookingModal";
import { getStartTimeSortKey } from "../services/bookingImportParser";

interface DailyScheduleProps {
  bookings: Booking[];
  onUpdateBookingStatus: (id: string, newStatus: BookingStatus, updates?: Partial<Booking>) => void;
  onUpdateBooking?: (id: string, updates: Partial<Booking>) => void;
  onDeleteBooking: (id: string) => void;
  onClearAllBookings?: () => void;
  onOpenImport?: () => void;
}

export default function DailySchedule({
  bookings,
  onUpdateBookingStatus,
  onUpdateBooking,
  onDeleteBooking,
  onClearAllBookings,
  onOpenImport
}: DailyScheduleProps) {
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [editingAmountId, setEditingAmountId] = useState<string | null>(null);
  const [editingAmountValue, setEditingAmountValue] = useState<string>("");

  const startEditingFinalAmount = (booking: Booking) => {
    setEditingAmountId(booking.id);
    setEditingAmountValue(String(booking.totalAmount));
  };

  const cancelEditingFinalAmount = () => {
    setEditingAmountId(null);
    setEditingAmountValue("");
  };

  const saveFinalAmount = (booking: Booking) => {
    if (!onUpdateBooking) {
      cancelEditingFinalAmount();
      return;
    }
    const parsed = parseInt(editingAmountValue, 10);
    const nextAmount = Number.isNaN(parsed) ? booking.totalAmount : Math.max(0, parsed);
    if (nextAmount !== booking.totalAmount) {
      onUpdateBooking(booking.id, { totalAmount: nextAmount });
    }
    cancelEditingFinalAmount();
  };

  const todayDateStr = useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const [selectedDate, setSelectedDate] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>("All");

  const formatDateFriendly = (dateStr: string) => {
    if (dateStr === "all") return "All Sessions (Full Timeline)";
    try {
      const d = new Date(dateStr + "T00:00:00");
      return d.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      });
    } catch {
      return dateStr;
    }
  };

  const bookingDates = useMemo(() => {
    const dates = new Set<string>();
    bookings.forEach((b) => {
      if (b.date) dates.add(b.date);
    });
    return Array.from(dates).sort().reverse();
  }, [bookings]);

  const filteredBookings = bookings.filter((b) => {
    const matchesDate = selectedDate === "all" || b.date === selectedDate;
    const matchesSearch =
      b.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.phoneNumber && b.phoneNumber.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (b.equipment && b.equipment.some((e) => e.toLowerCase().includes(searchQuery.toLowerCase()))) ||
      (b.customRequests && b.customRequests.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesType = selectedTypeFilter === "All" || b.type === selectedTypeFilter;

    return matchesDate && matchesSearch && matchesType;
  });

  const sortedBookings = [...filteredBookings].sort((a, b) => {
    if (selectedDate === "all") {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
    }
    const timeCmp = getStartTimeSortKey(a.timeSlot) - getStartTimeSortKey(b.timeSlot);
    if (timeCmp !== 0) return timeCmp;
    return (b.createdAt || "").localeCompare(a.createdAt || "");
  });

  const getStatusColor = (status: BookingStatus) => {
    switch (status) {
      case "Live Now":
        return "bg-rose-50 dark:bg-rose-950/70 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300";
      case "Up Next":
        return "bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300";
      case "Completed":
        return "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300";
      case "Cancelled":
        return "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400";
    }
  };

  const getSessionTypeIcon = (type: BookingType) => {
    switch (type) {
      case "Jam":
        return <Music className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />;
      case "Karaoke":
        return <Mic2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />;
      case "Recording":
        return <FileAudio className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />;
    }
  };

  const isJustLocked = (createdAt?: string) => {
    if (!createdAt) return false;
    try {
      const createdTime = new Date(createdAt).getTime();
      return Date.now() - createdTime < 15 * 60 * 1000;
    } catch {
      return false;
    }
  };

  const ongoingBookings = bookings.filter((b) => b.status === "Live Now");

  return (
    <div className="space-y-5 relative z-10">
      {editingBooking && onUpdateBooking && (
        <EditBookingModal
          booking={editingBooking}
          onSave={onUpdateBooking}
          onClose={() => setEditingBooking(null)}
        />
      )}

      {/* FILTER CARD */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 transition-colors">
        <div className="flex flex-col lg:flex-row gap-3 items-start lg:items-center justify-between">
          {/* Date Filter Preset Buttons */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setSelectedDate("all")}
              className={`text-xs font-semibold px-3.5 py-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-1.5 ${
                selectedDate === "all"
                  ? "bg-teal-600 dark:bg-teal-500 border-teal-600 dark:border-teal-500 text-white dark:text-slate-950 shadow-xs"
                  : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>All Sessions ({bookings.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedDate(todayDateStr)}
              className={`text-xs font-semibold px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                selectedDate === todayDateStr
                  ? "bg-teal-600 dark:bg-teal-500 border-teal-600 dark:border-teal-500 text-white dark:text-slate-950 shadow-xs"
                  : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
              }`}
            >
              Today
            </button>

            {bookingDates.slice(0, 3).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDate(d)}
                className={`text-xs font-mono font-semibold px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                  selectedDate === d
                    ? "bg-teal-600 dark:bg-teal-500 border-teal-600 dark:border-teal-500 text-white dark:text-slate-950 shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          {/* Date Picker & Clear All Sessions Action */}
          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Filter Date:</span>
              <input
                type="date"
                value={selectedDate === "all" ? "" : selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || "all")}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600 cursor-pointer text-xs font-mono"
              />
              {selectedDate !== "all" && (
                <button
                  type="button"
                  onClick={() => setSelectedDate("all")}
                  className="text-xs text-teal-700 dark:text-teal-400 hover:underline font-semibold cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="cursor-pointer bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 px-3 py-1.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                title="Import recovered bookings"
              >
                <Upload className="h-3.5 w-3.5 shrink-0" />
                <span>Import Data</span>
              </button>
            )}

            {onClearAllBookings &&
              (showClearConfirm ? (
                <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 p-1.5 rounded-xl animate-fadeIn">
                  <span className="text-xs text-rose-800 dark:text-rose-200 font-semibold px-1">Clear all?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllBookings();
                      setShowClearConfirm(false);
                    }}
                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Yes, Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowClearConfirm(false)}
                    className="px-2 py-1 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(true)}
                  disabled={bookings.length === 0}
                  className="cursor-pointer bg-white hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-3 py-1.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Clear all scheduled sessions"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear All</span>
                </button>
              ))}
          </div>
        </div>

        {/* Search + Responsive Session Type Segmented Filter + Count */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="md:col-span-5 relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search client/band name, phone, requests..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl text-xs sm:text-sm input-interactive focus:outline-none"
            />
          </div>

          <div className="md:col-span-5 grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            {["All", "Jam", "Karaoke", "Recording"].map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedTypeFilter(type)}
                className={`text-xs font-semibold py-1.5 px-1 rounded-lg transition-colors cursor-pointer truncate ${
                  selectedTypeFilter === type
                    ? "bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs ring-1 ring-slate-200 dark:ring-slate-700"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {type}
              </button>
            ))}
          </div>

          <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700">
            <Filter className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>
              Showing: <strong className="text-slate-900 dark:text-white font-bold tabular-nums">{sortedBookings.length}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* ONGOING LIVE SESSIONS SECTION */}
      {ongoingBookings.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
            </span>
            <h3 className="text-xs font-bold tracking-wider uppercase text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
              <span>Ongoing Live Sessions ({ongoingBookings.length})</span>
            </h3>
          </div>

          <div className="space-y-3">
            {ongoingBookings.map((b) => (
              <div
                key={`live-active-${b.id}`}
                className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-rose-200 dark:border-rose-900/70 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 px-2.5 py-0.5 rounded-md border border-rose-200 dark:border-rose-800">
                      {b.type} Session
                    </span>
                    <h4 className="text-lg font-bold text-slate-900 dark:text-white">{b.clientName}</h4>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {b.phoneNumber && (
                      <a
                        href={`tel:${b.phoneNumber}`}
                        className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 w-fit"
                      >
                        <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>{b.phoneNumber}</span>
                      </a>
                    )}
                    {onUpdateBooking && (
                      <button
                        type="button"
                        onClick={() => setEditingBooking(b)}
                        className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-teal-50 dark:bg-slate-800 dark:hover:bg-teal-950/70 text-slate-700 dark:text-slate-200 hover:text-teal-800 dark:hover:text-teal-300 border border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Edit booking details"
                      >
                        <Pencil className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                </div>

                <LiveCountdown
                  booking={b}
                  onUpdateBookingStatus={onUpdateBookingStatus}
                  onUpdateBooking={onUpdateBooking}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TIMELINE LIST */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Schedule — <span className="text-slate-500 dark:text-slate-400 font-medium">{formatDateFriendly(selectedDate)}</span>
          </h3>
        </div>

        {sortedBookings.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center shadow-sm">
            <AlertCircle className="h-9 w-9 text-slate-400 dark:text-slate-500 mx-auto mb-3" />
            <p className="text-sm text-slate-800 dark:text-slate-100 font-bold">No sessions found for this filter</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Click{" "}
              <button
                type="button"
                className="text-teal-700 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                onClick={() => setSelectedDate("all")}
              >
                All Sessions
              </button>{" "}
              above to view all scheduled sessions, or add a new booking from the Bookings tab.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedBookings.map((booking) => {
              const justLocked = isJustLocked(booking.createdAt);
              const isLive = booking.status === "Live Now";

              return (
                <div
                  key={booking.id}
                  id={`booking-card-${booking.id}`}
                  className={`bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border shadow-sm transition-colors ${
                    isLive
                      ? "border-rose-300 dark:border-rose-800 ring-1 ring-rose-100 dark:ring-rose-950"
                      : justLocked
                      ? "border-teal-300 dark:border-teal-700 ring-1 ring-teal-50 dark:ring-teal-950"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  {/* Main Session Identity Info */}
                  <div className="space-y-2.5 flex-1 w-full min-w-0">
                    {/* Top Metadata Row */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {justLocked && (
                        <span className="px-2 py-0.5 rounded-md bg-teal-600 dark:bg-teal-500 text-white dark:text-slate-950 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                          <Sparkles className="h-3 w-3" /> New
                        </span>
                      )}

                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                        {getSessionTypeIcon(booking.type)}
                        <span>{booking.type}</span>
                      </span>

                      <span className="font-mono font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                        <span>{booking.date}</span>
                      </span>

                      <span className="font-mono font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                        <span>{booking.hours}h</span>
                        {booking.timeSlot && !booking.timeSlot.includes("Session") && (
                          <span className="text-slate-500 dark:text-slate-400">({booking.timeSlot})</span>
                        )}
                      </span>

                      <span
                        className={`text-[11px] font-semibold py-0.5 px-2.5 border rounded-lg ${getStatusColor(
                          booking.status
                        )}`}
                      >
                        {booking.status}
                      </span>
                    </div>

                    {/* Client / Band Name & Phone */}
                    <div className="space-y-1">
                      <h4 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight break-words">
                        {booking.clientName}
                      </h4>

                      {booking.phoneNumber ? (
                        <a
                          href={`tel:${booking.phoneNumber}`}
                          className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline"
                          title="Click to dial client"
                        >
                          <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>{booking.phoneNumber}</span>
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500 block">No phone provided</span>
                      )}

                      {booking.customRequests && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                          <strong className="text-slate-800 dark:text-slate-100 text-[11px] uppercase tracking-wider block mb-0.5">
                            Special Requests
                          </strong>
                          &ldquo;{booking.customRequests}&rdquo;
                        </p>
                      )}
                    </div>

                    {/* LIVE COUNTDOWN FOR ONGOING BOOKING */}
                    {isLive && (
                      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <LiveCountdown
                          booking={booking}
                          onUpdateBookingStatus={onUpdateBookingStatus}
                          onUpdateBooking={onUpdateBooking}
                        />
                      </div>
                    )}

                    {/* Configured Equipment list */}
                    {booking.equipment && booking.equipment.length > 0 && (
                      <div>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
                          Assigned Gear &amp; Setup
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {booking.equipment.map((eq) => (
                            <span
                              key={eq}
                              className="bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-[11px] px-2 py-0.5 rounded-md font-medium"
                            >
                              {eq}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Price Summary, Status Toggle, and Delete Action Row */}
                  <div className="w-full md:w-auto pt-3 md:pt-0 border-t md:border-t-0 border-slate-200 dark:border-slate-800 flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center gap-3 shrink-0">
                    {(() => {
                      const calculatedAmount = Math.round(booking.finalRate * booking.hours);
                      const isCustomAmount = booking.totalAmount !== calculatedAmount;
                      const isEditingThisAmount = editingAmountId === booking.id;

                      return (
                        <div className="text-left md:text-right">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                            Final Amount
                          </span>

                          {isEditingThisAmount ? (
                            <div className="mt-1 flex items-center md:justify-end gap-1.5 flex-wrap">
                              <div className="relative w-28">
                                <span className="absolute left-2.5 top-1.5 text-xs font-mono font-bold text-teal-600 dark:text-teal-400 pointer-events-none">
                                  ₹
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  step={50}
                                  autoFocus
                                  aria-label={`Final amount for ${booking.clientName}`}
                                  value={editingAmountValue}
                                  onChange={(e) => setEditingAmountValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      saveFinalAmount(booking);
                                    } else if (e.key === "Escape") {
                                      cancelEditingFinalAmount();
                                    }
                                  }}
                                  className="w-full pl-6 pr-2 py-1 rounded-lg bg-white dark:bg-slate-950 border border-teal-500 text-sm font-mono font-extrabold text-slate-900 dark:text-white text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => saveFinalAmount(booking)}
                                title="Save final amount"
                                className="p-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 cursor-pointer transition-colors"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEditingFinalAmount}
                                title="Cancel"
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                              {Number(editingAmountValue) !== calculatedAmount && (
                                <button
                                  type="button"
                                  onClick={() => setEditingAmountValue(String(calculatedAmount))}
                                  title={`Reset to booking calculation (₹${calculatedAmount.toLocaleString()})`}
                                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span>₹{calculatedAmount.toLocaleString()}</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center md:justify-end gap-1.5">
                              <span className="text-xl sm:text-2xl font-extrabold font-mono text-slate-900 dark:text-white tabular-nums">
                                ₹{booking.totalAmount.toLocaleString()}
                              </span>
                              {onUpdateBooking && (
                                <button
                                  type="button"
                                  onClick={() => startEditingFinalAmount(booking)}
                                  title="Edit final amount paid"
                                  aria-label={`Edit final amount for ${booking.clientName}`}
                                  className="p-1 rounded-lg text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}

                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums flex items-center md:justify-end gap-1.5 flex-wrap">
                            <span>
                              ₹{booking.finalRate}/hr &times; {booking.hours}h
                            </span>
                            {isCustomAmount && (
                              <>
                                <span aria-hidden="true">&middot;</span>
                                <span className="text-teal-700 dark:text-teal-400 font-sans font-semibold">
                                  Custom
                                </span>
                                {onUpdateBooking && !isEditingThisAmount && (
                                  <button
                                    type="button"
                                    onClick={() => onUpdateBooking(booking.id, { totalAmount: calculatedAmount })}
                                    className="text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 underline underline-offset-2 font-sans cursor-pointer"
                                    title={`Reset to ₹${calculatedAmount.toLocaleString()}`}
                                  >
                                    Reset
                                  </button>
                                )}
                              </>
                            )}
                          </div>

                          {(booking.advancePaid || 0) > 0 && (
                            <div className="mt-1 inline-flex flex-wrap items-center md:justify-end gap-1.5 text-[11px] font-mono tabular-nums">
                              <span className="text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded-md">
                                Adv ₹{(booking.advancePaid || 0).toLocaleString()}
                              </span>
                              {booking.status !== "Completed" && booking.status !== "Cancelled" && (
                                <span className="text-amber-800 dark:text-amber-300 font-semibold bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-1.5 py-0.5 rounded-md">
                                  Bal ₹{Math.max(0, booking.totalAmount - (booking.advancePaid || 0)).toLocaleString()}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Status update selector, Edit & Trash */}
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {booking.status !== "Completed" && booking.status !== "Cancelled" && (
                        <button
                          type="button"
                          title="Advance Status"
                          onClick={() => {
                            const next = booking.status === "Up Next" ? "Live Now" : "Completed";
                            onUpdateBookingStatus(booking.id, next);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-600 dark:bg-teal-950/70 dark:hover:bg-teal-500 text-teal-700 dark:text-teal-300 hover:text-white dark:hover:text-slate-950 border border-teal-200 dark:border-teal-800 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {booking.status === "Up Next" ? "Go Live" : "Complete ✓"}
                        </button>
                      )}

                      {booking.status === "Completed" && (
                        <span className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1.5 rounded-xl flex items-center gap-1 select-none">
                          <Check className="h-3.5 w-3.5" /> Settled
                        </span>
                      )}

                      {booking.status === "Cancelled" && (
                        <span className="text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-xl select-none">
                          Cancelled
                        </span>
                      )}

                      {onUpdateBooking && (
                        <button
                          type="button"
                          title="Edit booking details"
                          onClick={() => setEditingBooking(booking)}
                          className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-teal-50 dark:bg-slate-800 dark:hover:bg-teal-950/70 border border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-700 text-slate-700 dark:text-slate-200 hover:text-teal-800 dark:hover:text-teal-300 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                          <span>Edit</span>
                        </button>
                      )}

                      <button
                        type="button"
                        title="Remove session"
                        onClick={() => {
                          if (
                            confirm(
                              `Are you absolutely sure you want to remove ${booking.clientName} from the logs?`
                            )
                          ) {
                            onDeleteBooking(booking.id);
                          }
                        }}
                        className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-700 text-slate-500 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

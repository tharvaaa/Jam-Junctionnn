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
  Radio
} from "lucide-react";
import LiveCountdown from "./LiveCountdown";

interface DailyScheduleProps {
  bookings: Booking[];
  onUpdateBookingStatus: (id: string, newStatus: BookingStatus, updates?: Partial<Booking>) => void;
  onUpdateBooking?: (id: string, updates: Partial<Booking>) => void;
  onDeleteBooking: (id: string) => void;
  onClearAllBookings?: () => void;
}

export default function DailySchedule({
  bookings,
  onUpdateBookingStatus,
  onUpdateBooking,
  onDeleteBooking,
  onClearAllBookings
}: DailyScheduleProps) {
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Today's real local ISO date string
  const todayDateStr = useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  // Calendar Filter state: default to "all" so newly locked bookings immediately appear in the timeline
  const [selectedDate, setSelectedDate] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>("All");

  // Format date helper for header view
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

  // Collect unique dates from actual bookings
  const bookingDates = useMemo(() => {
    const dates = new Set<string>();
    bookings.forEach((b) => {
      if (b.date) dates.add(b.date);
    });
    return Array.from(dates).sort().reverse();
  }, [bookings]);

  // Filtered Bookings list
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

  // Sort bookings: newest/upcoming sessions first
  const sortedBookings = [...filteredBookings].sort((a, b) => {
    if (selectedDate === "all") {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    }
    return (b.createdAt || "").localeCompare(a.createdAt || "");
  });

  const getStatusColor = (status: BookingStatus) => {
    switch (status) {
      case "Live Now":
        return "bg-rose-50 border-rose-200 text-rose-700";
      case "Up Next":
        return "bg-amber-50 border-amber-200 text-amber-800";
      case "Completed":
        return "bg-emerald-50 border-emerald-200 text-emerald-700";
      case "Cancelled":
        return "bg-slate-100 border-slate-200 text-slate-500";
    }
  };

  const getSessionTypeIcon = (type: BookingType) => {
    switch (type) {
      case "Jam":
        return <Music className="h-3.5 w-3.5 text-teal-600" />;
      case "Karaoke":
        return <Mic2 className="h-3.5 w-3.5 text-amber-600" />;
      case "Recording":
        return <FileAudio className="h-3.5 w-3.5 text-indigo-600" />;
    }
  };

  // Helper to check if a booking was created within the last 15 minutes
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
      {/* FILTER CARD */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 items-start lg:items-center justify-between">
          {/* Date Filter Preset Buttons (responsive flex-wrap, zero overflow) */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setSelectedDate("all")}
              className={`text-xs font-semibold px-3.5 py-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-1.5 ${
                selectedDate === "all"
                  ? "bg-teal-600 border-teal-600 text-white shadow-xs"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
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
                  ? "bg-teal-600 border-teal-600 text-white shadow-xs"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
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
                    ? "bg-teal-600 border-teal-600 text-white shadow-xs"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          {/* Date Picker & Clear All Sessions Action */}
          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Filter Date:</span>
              <input
                type="date"
                value={selectedDate === "all" ? "" : selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || "all")}
                className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-slate-900 focus:outline-none focus:border-teal-600 cursor-pointer text-xs font-mono"
              />
              {selectedDate !== "all" && (
                <button
                  type="button"
                  onClick={() => setSelectedDate("all")}
                  className="text-xs text-teal-700 hover:underline font-semibold cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {onClearAllBookings &&
              (showClearConfirm ? (
                <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 p-1.5 rounded-xl animate-fadeIn">
                  <span className="text-xs text-rose-800 font-semibold px-1">Clear all?</span>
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
                    className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(true)}
                  disabled={bookings.length === 0}
                  className="cursor-pointer bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 px-3 py-1.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Clear all scheduled sessions"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear All</span>
                </button>
              ))}
          </div>
        </div>

        {/* Search + Responsive Session Type Segmented Filter + Count */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-200">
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

          {/* Type Filter Segmented Control — crisp 4-col grid fits mobile & desktop with zero overflow */}
          <div className="md:col-span-5 grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
            {["All", "Jam", "Karaoke", "Recording"].map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedTypeFilter(type)}
                className={`text-xs font-semibold py-1.5 px-1 rounded-lg transition-colors cursor-pointer truncate ${
                  selectedTypeFilter === type
                    ? "bg-white text-teal-700 shadow-xs ring-1 ring-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {type}
              </button>
            ))}
          </div>

          <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-1.5 text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
            <Filter className="h-3.5 w-3.5 text-teal-600 shrink-0" />
            <span>
              Showing: <strong className="text-slate-900 font-bold tabular-nums">{sortedBookings.length}</strong>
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
            <h3 className="text-xs font-bold tracking-wider uppercase text-rose-700 flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-rose-600" />
              <span>Ongoing Live Sessions ({ongoingBookings.length})</span>
            </h3>
          </div>

          <div className="space-y-3">
            {ongoingBookings.map((b) => (
              <div
                key={`live-active-${b.id}`}
                className="bg-white rounded-2xl p-4 sm:p-5 border border-rose-200 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3 pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold bg-rose-50 text-rose-700 px-2.5 py-0.5 rounded-md border border-rose-200">
                      {b.type} Session
                    </span>
                    <h4 className="text-lg font-bold text-slate-900">{b.clientName}</h4>
                  </div>
                  {b.phoneNumber && (
                    <a
                      href={`tel:${b.phoneNumber}`}
                      className="text-xs font-mono font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200 w-fit"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-600" />
                      <span>{b.phoneNumber}</span>
                    </a>
                  )}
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
          <h3 className="text-sm font-bold text-slate-800">
            Schedule — <span className="text-slate-500 font-medium">{formatDateFriendly(selectedDate)}</span>
          </h3>
        </div>

        {sortedBookings.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-sm">
            <AlertCircle className="h-9 w-9 text-slate-400 mx-auto mb-3" />
            <p className="text-sm text-slate-800 font-bold">No sessions found for this filter</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Click{" "}
              <button
                type="button"
                className="text-teal-700 font-semibold hover:underline cursor-pointer"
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
                  className={`bg-white rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border shadow-sm transition-colors ${
                    isLive
                      ? "border-rose-300 ring-1 ring-rose-100"
                      : justLocked
                      ? "border-teal-300 ring-1 ring-teal-50"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {/* Main Session Identity Info */}
                  <div className="space-y-2.5 flex-1 w-full min-w-0">
                    {/* Top Metadata Row */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {justLocked && (
                        <span className="px-2 py-0.5 rounded-md bg-teal-600 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                          <Sparkles className="h-3 w-3" /> New
                        </span>
                      )}

                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 flex items-center gap-1.5 font-semibold text-slate-800">
                        {getSessionTypeIcon(booking.type)}
                        <span>{booking.type}</span>
                      </span>

                      <span className="font-mono font-medium text-slate-600 flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-teal-600" />
                        <span>{booking.date}</span>
                      </span>

                      <span className="font-mono font-medium text-slate-700 flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200 tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-teal-600" />
                        <span>{booking.hours}h</span>
                        {booking.timeSlot && !booking.timeSlot.includes("Session") && (
                          <span className="text-slate-500">({booking.timeSlot})</span>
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
                      <h4 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight break-words">
                        {booking.clientName}
                      </h4>

                      {booking.phoneNumber ? (
                        <a
                          href={`tel:${booking.phoneNumber}`}
                          className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                          title="Click to dial client"
                        >
                          <Phone className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{booking.phoneNumber}</span>
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400 block">No phone provided</span>
                      )}

                      {booking.customRequests && (
                        <p className="text-xs text-slate-600 mt-1.5 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                          <strong className="text-slate-800 text-[11px] uppercase tracking-wider block mb-0.5">
                            Special Requests
                          </strong>
                          &ldquo;{booking.customRequests}&rdquo;
                        </p>
                      )}
                    </div>

                    {/* LIVE COUNTDOWN FOR ONGOING BOOKING */}
                    {isLive && (
                      <div className="mt-2 pt-2 border-t border-slate-200">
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
                        <span className="text-[11px] font-medium text-slate-500 block mb-1">
                          Assigned Gear &amp; Setup
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {booking.equipment.map((eq) => (
                            <span
                              key={eq}
                              className="bg-teal-50 border border-teal-200 text-teal-800 text-[11px] px-2 py-0.5 rounded-md font-medium"
                            >
                              {eq}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Price Summary, Status Toggle, and Delete Action Row */}
                  <div className="w-full md:w-auto pt-3 md:pt-0 border-t md:border-t-0 border-slate-200 flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center gap-3 shrink-0">
                    <div className="text-left md:text-right">
                      <span className="text-[11px] font-medium text-slate-500 block">Payout Value</span>
                      <span className="text-xl sm:text-2xl font-extrabold font-mono text-slate-900 block tabular-nums">
                        ₹{booking.totalAmount.toLocaleString()}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono block tabular-nums">
                        ₹{booking.finalRate}/hr &times; {booking.hours}h
                      </span>
                      {(booking.advancePaid || 0) > 0 && (
                        <div className="mt-1 inline-flex flex-wrap items-center md:justify-end gap-1.5 text-[11px] font-mono tabular-nums">
                          <span className="text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                            Adv ₹{(booking.advancePaid || 0).toLocaleString()}
                          </span>
                          {booking.status !== "Completed" && booking.status !== "Cancelled" && (
                            <span className="text-amber-800 font-semibold bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md">
                              Bal ₹{Math.max(0, booking.totalAmount - (booking.advancePaid || 0)).toLocaleString()}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Status update selector & Trash */}
                    <div className="flex items-center gap-2">
                      {booking.status !== "Completed" && booking.status !== "Cancelled" && (
                        <button
                          type="button"
                          title="Advance Status"
                          onClick={() => {
                            const next = booking.status === "Up Next" ? "Live Now" : "Completed";
                            onUpdateBookingStatus(booking.id, next);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-600 text-teal-700 hover:text-white border border-teal-200 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {booking.status === "Up Next" ? "Go Live" : "Complete ✓"}
                        </button>
                      )}

                      {booking.status === "Completed" && (
                        <span className="text-xs text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-xl flex items-center gap-1 select-none">
                          <Check className="h-3.5 w-3.5" /> Settled
                        </span>
                      )}

                      {booking.status === "Cancelled" && (
                        <span className="text-xs text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-xl select-none">
                          Cancelled
                        </span>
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
                        className="p-2 rounded-xl bg-white border border-slate-200 hover:border-rose-300 text-slate-500 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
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

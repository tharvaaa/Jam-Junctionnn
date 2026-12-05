/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo } from "react";
import { Booking, BookingType, EmailLog } from "../types";
import {
  TrendingUp,
  Mail,
  Check,
  Download,
  Layers,
  ShieldCheck,
  MailPlus,
  RefreshCw,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Share2,
  Copy,
  Send,
  X
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell
} from "recharts";
import { ALLOWED_ADMIN_EMAILS, getCachedWorkspaceToken } from "../firebase";
import { sendCustomEmailViaGmail } from "../services/googleWorkspace";

interface RevenueAnalyticsProps {
  bookings: Booking[];
  onSendEmailLog: (log: EmailLog) => void;
  userEmail: string;
  onWorkspaceTokenChange?: (connected: boolean) => void;
}

interface DailyIncomeItem {
  dayNumber: number;
  dayLabel: string;
  fullDate: string;
  dayOfWeek: string;
  totalRevenue: number;
  jamRevenue: number;
  karaokeRevenue: number;
  recordingRevenue: number;
  bookingCount: number;
  totalHours: number;
  isToday: boolean;
}

export default function RevenueAnalytics({
  bookings,
  onSendEmailLog,
  onWorkspaceTokenChange
}: RevenueAnalyticsProps) {
  const [chartMode, setChartMode] = useState<"stacked" | "total">("stacked");

  // Share Analytics Modal & Dispatch States
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState(ALLOWED_ADMIN_EMAILS.join(", "));
  const [isSharing, setIsSharing] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [shareProgressMsg, setShareProgressMsg] = useState<string>("");

  // Default month: latest booking month or current month
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    if (bookings.length > 0) {
      const sorted = [...bookings].sort((a, b) => b.date.localeCompare(a.date));
      return sorted[0].date.slice(0, 7);
    }
    return new Date().toISOString().slice(0, 7);
  });

  // Today's real local ISO date (YYYY-MM-DD)
  const todayStr = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }, []);

  // Filter bookings for selected month
  const monthBookings = useMemo(() => {
    return bookings.filter((b) => b.date && b.date.startsWith(selectedMonth));
  }, [bookings, selectedMonth]);

  // Compute monthly stats
  const totalRevenue = useMemo(() => {
    return monthBookings.reduce((sum, b) => {
      return b.status !== "Cancelled" ? sum + b.totalAmount : sum;
    }, 0);
  }, [monthBookings]);

  const totalSessions = useMemo(() => {
    return monthBookings.filter((b) => b.status !== "Cancelled").length;
  }, [monthBookings]);

  const totalHours = useMemo(() => {
    return monthBookings
      .filter((b) => b.status !== "Cancelled")
      .reduce((sum, b) => sum + b.hours, 0);
  }, [monthBookings]);

  const totalAdvancePaid = useMemo(() => {
    return monthBookings.reduce((sum, b) => {
      if (b.status === "Cancelled") return sum;
      return sum + Math.max(0, b.advancePaid || 0);
    }, 0);
  }, [monthBookings]);

  const advanceBookingsCount = useMemo(() => {
    return monthBookings.filter((b) => b.status !== "Cancelled" && (b.advancePaid || 0) > 0).length;
  }, [monthBookings]);

  const totalRemainingBalance = useMemo(() => {
    return monthBookings.reduce((sum, b) => {
      if (b.status === "Cancelled") return sum;
      const adv = Math.max(0, b.advancePaid || 0);
      return sum + Math.max(0, b.totalAmount - adv);
    }, 0);
  }, [monthBookings]);

  const pendingToCollect = useMemo(() => {
    return monthBookings.reduce((sum, b) => {
      if (b.status === "Cancelled" || b.status === "Completed") return sum;
      const adv = Math.max(0, b.advancePaid || 0);
      return sum + Math.max(0, b.totalAmount - adv);
    }, 0);
  }, [monthBookings]);

  const avgHourlyRate = totalHours > 0 ? Math.round(totalRevenue / totalHours) : 0;

  // Compute Daily Income array for the entire month (1 to daysInMonth)
  const dailyIncomeData: DailyIncomeItem[] = useMemo(() => {
    if (!selectedMonth || selectedMonth.length !== 7) return [];

    const [yearStr, monthStr] = selectedMonth.split("-");
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);

    const daysInMonth = new Date(year, month, 0).getDate();
    const daysList: DailyIncomeItem[] = [];
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    for (let d = 1; d <= daysInMonth; d++) {
      const dayPad = String(d).padStart(2, "0");
      const fullDate = `${selectedMonth}-${dayPad}`;
      const dateObj = new Date(year, month - 1, d);
      const dayOfWeek = dayNames[dateObj.getDay()];

      const dayBookings = monthBookings.filter(
        (b) => b.date === fullDate && b.status !== "Cancelled"
      );

      const dayTotalRevenue = dayBookings.reduce((sum, b) => sum + b.totalAmount, 0);
      const dayJamRevenue = dayBookings
        .filter((b) => b.type === "Jam")
        .reduce((sum, b) => sum + b.totalAmount, 0);
      const dayKaraokeRevenue = dayBookings
        .filter((b) => b.type === "Karaoke")
        .reduce((sum, b) => sum + b.totalAmount, 0);
      const dayRecordingRevenue = dayBookings
        .filter((b) => b.type === "Recording")
        .reduce((sum, b) => sum + b.totalAmount, 0);
      const dayHours = dayBookings.reduce((sum, b) => sum + b.hours, 0);

      daysList.push({
        dayNumber: d,
        dayLabel: String(d),
        fullDate,
        dayOfWeek,
        totalRevenue: dayTotalRevenue,
        jamRevenue: dayJamRevenue,
        karaokeRevenue: dayKaraokeRevenue,
        recordingRevenue: dayRecordingRevenue,
        bookingCount: dayBookings.length,
        totalHours: dayHours,
        isToday: fullDate === todayStr || fullDate === "2026-05-26"
      });
    }

    return daysList;
  }, [selectedMonth, monthBookings, todayStr]);

  // Daily statistics metrics
  const dailyStats = useMemo(() => {
    let peakDay: DailyIncomeItem | null = null;
    let activeDaysCount = 0;
    let todayIncome = 0;

    dailyIncomeData.forEach((day) => {
      if (day.totalRevenue > 0) {
        activeDaysCount++;
        if (!peakDay || day.totalRevenue > peakDay.totalRevenue) {
          peakDay = day;
        }
      }
      if (day.isToday) {
        todayIncome = day.totalRevenue;
      }
    });

    const avgDailyIncome = activeDaysCount > 0 ? Math.round(totalRevenue / activeDaysCount) : 0;

    return {
      peakDay,
      activeDaysCount,
      todayIncome,
      avgDailyIncome
    };
  }, [dailyIncomeData, totalRevenue]);

  // Breakdown by type
  const getBreakdownByType = (type: BookingType) => {
    const typeBookings = monthBookings.filter((b) => b.type === type && b.status !== "Cancelled");
    const count = typeBookings.length;
    const hoursCount = typeBookings.reduce((sum, b) => sum + b.hours, 0);
    const revenue = typeBookings.reduce((sum, b) => sum + b.totalAmount, 0);
    const percentage = totalRevenue > 0 ? (revenue / totalRevenue) * 100 : 0;

    return { type, count, hoursCount, revenue, percentage };
  };

  const jamBreakdown = getBreakdownByType("Jam");
  const karaokeBreakdown = getBreakdownByType("Karaoke");
  const recordingBreakdown = getBreakdownByType("Recording");

  const breakdowns = [jamBreakdown, karaokeBreakdown, recordingBreakdown];

  // Month navigation helpers
  const handlePrevMonth = () => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const prevDate = new Date(y, m - 2, 1);
    const prevStr = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;
    setSelectedMonth(prevStr);
  };

  const handleNextMonth = () => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const nextDate = new Date(y, m, 1);
    const nextStr = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}`;
    setSelectedMonth(nextStr);
  };

  const formatMonthTitle = (monthStr: string) => {
    try {
      const [y, m] = monthStr.split("-").map(Number);
      const d = new Date(y, m - 1, 1);
      return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    } catch {
      return monthStr;
    }
  };

  // Compile Comprehensive Monthly Report
  const generateMonthlyAuditReport = () => {
    const formattedMonth = formatMonthTitle(selectedMonth);

    const sortedBookings = [...monthBookings].sort(
      (a, b) => a.date.localeCompare(b.date) || a.timeSlot.localeCompare(b.timeSlot)
    );

    let bookingRowsText = "";
    sortedBookings.forEach((b, index) => {
      const adv = Math.max(0, b.advancePaid || 0);
      const rem = Math.max(0, b.totalAmount - adv);
      bookingRowsText += `
${index + 1}. ${b.clientName} [${b.type}]
   • Date: ${b.date} | Time: ${b.timeSlot}
   • Duration: ${b.hours} hrs @ ₹${b.finalRate}/hr
   • Total Amount: ₹${b.totalAmount} | Advance Paid: ₹${adv} | Remaining: ₹${rem}
   • Status: ${b.status}
   • Contact: ${b.phoneNumber || "None provided"}
   • Requests: ${b.customRequests || "None"}
`;
    });

    const reportBody = `
============================================================
JAM JUNCTION - OFFICIAL MONTHLY FINANCIAL ANALYTICS
Statement for: ${formattedMonth.toUpperCase()}
Generated on: ${new Date().toLocaleString()}
Domain: jamjunction.me
Recipients: ${recipientEmail}
============================================================

1. CONSOLIDATED FINANCIAL SUMMARY:
------------------------------------------------------------
• Total Monthly Revenue: ₹${totalRevenue.toLocaleString()}
• Total Advance Paid: ₹${totalAdvancePaid.toLocaleString()} (${advanceBookingsCount} session${advanceBookingsCount !== 1 ? "s" : ""})
• Total Remaining Balance: ₹${totalRemainingBalance.toLocaleString()} (Pending on active/upcoming: ₹${pendingToCollect.toLocaleString()})
• Total Completed/Active Sessions: ${totalSessions}
• Total Studio Soundcheck Hours: ${totalHours} hrs
• Average Hourly Studio Yield: ₹${avgHourlyRate}/hr
• Active Operating Days: ${dailyStats.activeDaysCount} Days
• Daily Average Revenue: ₹${dailyStats.avgDailyIncome.toLocaleString()}/day
• Highest Single Day Yield: ${
      dailyStats.peakDay
        ? `₹${dailyStats.peakDay.totalRevenue.toLocaleString()} on ${dailyStats.peakDay.fullDate} (${dailyStats.peakDay.bookingCount} sessions)`
        : "None"
    }

2. SESSION CATEGORY BREAKDOWN:
------------------------------------------------------------
• Jam Sessions:
  Count: ${jamBreakdown.count} | Hours: ${jamBreakdown.hoursCount}h | Yield: ₹${jamBreakdown.revenue.toLocaleString()} (${jamBreakdown.percentage.toFixed(1)}%)
• Karaoke Sessions:
  Count: ${karaokeBreakdown.count} | Hours: ${karaokeBreakdown.hoursCount}h | Yield: ₹${karaokeBreakdown.revenue.toLocaleString()} (${karaokeBreakdown.percentage.toFixed(1)}%)
• Recording Sessions:
  Count: ${recordingBreakdown.count} | Hours: ${recordingBreakdown.hoursCount}h | Yield: ₹${recordingBreakdown.revenue.toLocaleString()} (${recordingBreakdown.percentage.toFixed(1)}%)

3. COMPREHENSIVE BOOKINGS LEDGER (${monthBookings.length} Total Records):
------------------------------------------------------------
${bookingRowsText.trim() || "No bookings recorded for this period."}

============================================================
Audit record compiled from JAM JUNCTION studio database.
All metrics synced across authorized studio accounts.
============================================================
`;
    return reportBody.trim();
  };

  // Dispatch full monthly analytics report via real Gmail API to all authorized studio accounts
  const handleShareAnalytics = async () => {
    if (isSharing) return;
    setIsSharing(true);
    setShareSuccess(false);
    setShareProgressMsg("Sending monthly statement via Gmail to all authorized studio accounts...");

    const formattedMonth = formatMonthTitle(selectedMonth);
    const reportText = generateMonthlyAuditReport();
    const mailId = "report_" + Date.now() + "_" + Math.random().toString(36).substring(2, 8);
    const recipientsList = recipientEmail
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const recipientsLabel = (
      recipientsList.length > 0 ? recipientsList : [...ALLOWED_ADMIN_EMAILS]
    ).join(", ");
    const subject = `📊 JAM JUNCTION - ${formattedMonth} Monthly Financial & Bookings Statement`;

    let status: "sent" | "failed" = "sent";
    let errorDetail = "";

    try {
      await sendCustomEmailViaGmail({
        to: recipientsList.length > 0 ? recipientsList : [...ALLOWED_ADMIN_EMAILS],
        subject,
        body: reportText
      });
      onWorkspaceTokenChange?.(!!getCachedWorkspaceToken());
    } catch (err: unknown) {
      status = "failed";
      errorDetail = err instanceof Error ? err.message : "Gmail send failed.";
      onWorkspaceTokenChange?.(!!getCachedWorkspaceToken());
    }

    const emailLog: EmailLog = {
      id: mailId,
      recipient: recipientsLabel,
      subject,
      body: errorDetail ? `${reportText}\n\nDispatch Note: ${errorDetail}` : reportText,
      type: "report",
      timestamp: new Date().toISOString(),
      status
    };

    onSendEmailLog(emailLog);
    setIsSharing(false);

    if (status === "sent") {
      setShareSuccess(true);
      setShareProgressMsg(`✓ Statement sent via Gmail to ${recipientsLabel}`);
      setTimeout(() => {
        setShareSuccess(false);
      }, 6000);
    } else {
      setShareSuccess(false);
      setShareProgressMsg(`Could not send Gmail: ${errorDetail}`);
    }
  };

  // Copy full report text
  const handleCopyReport = () => {
    const text = generateMonthlyAuditReport();
    navigator.clipboard.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  // Download CSV / Excel-ready report with Advance Paid & Remaining Balance calculations
  const handleDownloadCSV = () => {
    const headers = [
      "Client Name",
      "Phone",
      "Date",
      "Time Slot",
      "Session Type",
      "Duration (Hours)",
      "Rate (₹/hr)",
      "Total (₹)",
      "Advance Paid (₹)",
      "Remaining Balance (₹)",
      "Status",
      "Special Requests"
    ];
    const rows = monthBookings.map((b) => {
      const advance = Math.max(0, b.advancePaid || 0);
      const remaining = b.status === "Cancelled" ? 0 : Math.max(0, b.totalAmount - advance);
      return [
        `"${b.clientName.replace(/"/g, '""')}"`,
        `"${(b.phoneNumber || "").replace(/"/g, '""')}"`,
        b.date,
        `"${b.timeSlot}"`,
        b.type,
        b.hours,
        b.finalRate,
        b.totalAmount,
        advance,
        remaining,
        b.status,
        `"${(b.customRequests || "").replace(/"/g, '""')}"`
      ];
    });

    const summaryRow = [
      `"TOTAL (Active/Completed)"`,
      `""`,
      `""`,
      `""`,
      `""`,
      totalHours,
      `""`,
      totalRevenue,
      totalAdvancePaid,
      totalRemainingBalance,
      `"${totalSessions} Sessions"`,
      `""`
    ];

    const csvString = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(",")), summaryRow.join(",")].join("\n");
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `THE_JAM_JUNCTION_Report_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Light-Theme Recharts Tooltip
  const CustomBarTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data: DailyIncomeItem = payload[0].payload;
      return (
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xl text-left min-w-48 animate-fadeIn">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 gap-2">
            <span className="text-xs font-bold text-slate-900 font-mono">
              {data.fullDate} ({data.dayOfWeek})
            </span>
            {data.isToday && (
              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-700 font-semibold">
                Today
              </span>
            )}
          </div>

          <div className="mb-2">
            <span className="text-[11px] text-slate-500 block">Total Day Income</span>
            <span className="text-lg font-extrabold text-slate-900 font-mono tabular-nums">
              ₹{data.totalRevenue.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-500 font-mono block mt-0.5">
              {data.bookingCount} session{data.bookingCount !== 1 ? "s" : ""} &bull; {data.totalHours}h booked
            </span>
          </div>

          {data.totalRevenue > 0 && (
            <div className="space-y-1 pt-2 border-t border-slate-100 text-xs font-mono">
              {data.jamRevenue > 0 && (
                <div className="flex justify-between items-center text-teal-700">
                  <span>Jam</span>
                  <span className="font-bold">₹{data.jamRevenue.toLocaleString()}</span>
                </div>
              )}
              {data.karaokeRevenue > 0 && (
                <div className="flex justify-between items-center text-amber-700">
                  <span>Karaoke</span>
                  <span className="font-bold">₹{data.karaokeRevenue.toLocaleString()}</span>
                </div>
              )}
              {data.recordingRevenue > 0 && (
                <div className="flex justify-between items-center text-indigo-700">
                  <span>Recording</span>
                  <span className="font-bold">₹{data.recordingRevenue.toLocaleString()}</span>
                </div>
              )}
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  // Circular Donut breakdown
  const radius = 55;
  const strokeWidth = 12;
  const circumference = 2 * Math.PI * radius;

  let currentStrokeOffset = 0;
  const chartSegments = breakdowns.map((b) => {
    const rawValue = (b.percentage / 100) * circumference;
    const strokeDasharray = `${rawValue} ${circumference}`;
    const strokeDashoffset = -currentStrokeOffset;
    currentStrokeOffset += rawValue;

    const colors = {
      Jam: "#0d9488",
      Karaoke: "#d97706",
      Recording: "#4f46e5"
    };

    const gradientStartColors = {
      Jam: "url(#tealDonutGrad)",
      Karaoke: "url(#amberDonutGrad)",
      Recording: "url(#indigoDonutGrad)"
    };

    return {
      ...b,
      color: colors[b.type],
      gradient: gradientStartColors[b.type],
      strokeDasharray,
      strokeDashoffset
    };
  });

  return (
    <div className="space-y-5 relative z-10">
      {/* TOP HEADER CONTROLS */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 w-full lg:w-auto">
          <div className="h-10 w-10 bg-teal-50 rounded-xl flex items-center justify-center border border-teal-200 shrink-0">
            <BarChart3 className="h-5 w-5 text-teal-600" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                Revenue Analytics &amp; Daily Income
              </h2>
              <span className="text-[11px] bg-teal-50 border border-teal-200 text-teal-700 px-2 py-0.5 rounded-md font-semibold">
                {formatMonthTitle(selectedMonth)}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Daily revenue breakdown &amp; consolidated studio performance
            </p>
          </div>
        </div>

        {/* Month Selector, Current Month & Share Button */}
        <div className="flex items-center gap-2 w-full lg:w-auto justify-start lg:justify-end flex-wrap">
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 p-1 rounded-xl">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5 px-2 font-mono text-xs">
              <CalendarDays className="h-3.5 w-3.5 text-teal-600 shrink-0" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                className="bg-transparent text-slate-900 font-bold focus:outline-none cursor-pointer text-xs"
              />
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
              title="Next Month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSelectedMonth(todayStr.slice(0, 7))}
            className={`text-xs px-3 py-2 rounded-xl border font-semibold transition-colors cursor-pointer ${
              selectedMonth === todayStr.slice(0, 7)
                ? "bg-teal-50 border-teal-300 text-teal-800"
                : "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            }`}
          >
            Current Month
          </button>

          <button
            type="button"
            onClick={() => setIsShareModalOpen(true)}
            className="cursor-pointer bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-sm flex items-center gap-1.5 transition-colors"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share Analytics</span>
          </button>
        </div>
      </div>

      {/* SHARE ANALYTICS MODAL OVERLAY */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl p-5 sm:p-7 max-w-2xl w-full border border-slate-200 shadow-2xl space-y-5 relative max-h-[90vh] overflow-y-auto text-left">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                  <Share2 className="h-5 w-5 text-teal-600" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                    Share Monthly Analytics &amp; Booking Ledger
                  </h3>
                  <p className="text-xs text-slate-500">
                    Consolidated report for{" "}
                    <strong className="text-teal-700">{formatMonthTitle(selectedMonth)}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Recipient Input */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Recipient Email Addresses
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-teal-600" />
                <input
                  type="text"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl text-xs sm:text-sm font-mono input-interactive"
                  placeholder={ALLOWED_ADMIN_EMAILS.join(", ")}
                />
              </div>
            </div>

            {/* Quick Metrics Summary Preview */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs">
              <div>
                <span className="text-[11px] font-sans text-slate-500 block">Total Revenue</span>
                <span className="text-base font-bold text-teal-700 mt-0.5 block tabular-nums">
                  ₹{totalRevenue.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-sans text-slate-500 block">Advance Paid</span>
                <span className="text-base font-bold text-emerald-700 mt-0.5 block tabular-nums">
                  ₹{totalAdvancePaid.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-sans text-slate-500 block">Remaining Balance</span>
                <span className="text-base font-bold text-amber-700 mt-0.5 block tabular-nums">
                  ₹{totalRemainingBalance.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-sans text-slate-500 block">Total Bookings</span>
                <span className="text-base font-bold text-slate-900 mt-0.5 block tabular-nums">
                  {totalSessions}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-sans text-slate-500 block">Soundcheck Hrs</span>
                <span className="text-base font-bold text-slate-900 mt-0.5 block tabular-nums">
                  {totalHours}h
                </span>
              </div>
              <div>
                <span className="text-[11px] font-sans text-slate-500 block">Average Yield</span>
                <span className="text-base font-bold text-indigo-700 mt-0.5 block tabular-nums">
                  ₹{avgHourlyRate}/hr
                </span>
              </div>
            </div>

            {/* Report Content Preview Box */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">
                  Statement Preview ({monthBookings.length} Bookings Included)
                </span>
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="text-teal-700 hover:text-teal-900 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  {isCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{isCopied ? "Copied!" : "Copy Text"}</span>
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-700 max-h-52 overflow-y-auto whitespace-pre-wrap leading-relaxed select-text">
                {generateMonthlyAuditReport()}
              </div>
            </div>

            {/* Status Feedback */}
            {shareProgressMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 animate-fadeIn ${
                  shareSuccess
                    ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                    : "bg-teal-50 border border-teal-200 text-teal-800"
                }`}
              >
                {shareSuccess ? (
                  <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <RefreshCw className="h-4 w-4 animate-spin text-teal-600 shrink-0" />
                )}
                <span>{shareProgressMsg}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handleDownloadCSV}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(false)}
                  className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={handleShareAnalytics}
                  disabled={isSharing}
                  className="flex-1 sm:flex-none cursor-pointer bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold px-5 py-2 rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  {isSharing ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Send via Gmail</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DAILY INCOME RECHARTS BAR CHART PANEL */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm">
        {/* Chart Header & Mode Toggles */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 mb-5">
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">
              Daily Income Breakdown ({formatMonthTitle(selectedMonth)})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Hover or tap any day bar to inspect session payouts and hours booked
            </p>
          </div>

          {/* Visualization Mode Segmented Control */}
          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setChartMode("stacked")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                chartMode === "stacked"
                  ? "bg-white text-teal-700 shadow-xs ring-1 ring-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span>By Session</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode("total")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                chartMode === "total"
                  ? "bg-white text-teal-700 shadow-xs ring-1 ring-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5 shrink-0" />
              <span>Total</span>
            </button>
          </div>
        </div>

        {/* Daily Stats KPI Cards Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500">Today&apos;s Income</span>
            <div className="mt-1">
              <span className="text-xl font-extrabold text-slate-900 font-mono tabular-nums block">
                ₹{dailyStats.todayIncome.toLocaleString()}
              </span>
              <span className="text-[11px] text-teal-700 font-mono mt-0.5 block">
                {todayStr}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500">Month Peak Day</span>
            <div className="mt-1">
              <span className="text-xl font-extrabold text-teal-700 font-mono tabular-nums block">
                {dailyStats.peakDay ? `₹${dailyStats.peakDay.totalRevenue.toLocaleString()}` : "₹0"}
              </span>
              <span className="text-[11px] text-slate-500 font-mono mt-0.5 block truncate">
                {dailyStats.peakDay
                  ? `${dailyStats.peakDay.fullDate} (${dailyStats.peakDay.bookingCount} slots)`
                  : "No bookings"}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500">Active Studio Days</span>
            <div className="mt-1">
              <span className="text-xl font-extrabold text-indigo-700 font-mono tabular-nums block">
                {dailyStats.activeDaysCount} Days
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5 block">
                {((dailyStats.activeDaysCount / Math.max(dailyIncomeData.length, 1)) * 100).toFixed(0)}% month occupancy
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500">Daily Avg Yield</span>
            <div className="mt-1">
              <span className="text-xl font-extrabold text-amber-700 font-mono tabular-nums block">
                ₹{dailyStats.avgDailyIncome.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5 block">Per operating day</span>
            </div>
          </div>
        </div>

        {/* The Recharts Bar Chart Container */}
        <div className="w-full h-72 sm:h-80 relative">
          {dailyIncomeData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-slate-500 text-xs">
              No data available for {selectedMonth}.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailyIncomeData}
                margin={{ top: 12, right: 10, left: -10, bottom: 5 }}
              >
                <defs>
                  <linearGradient id="totalBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0d9488" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.65} />
                  </linearGradient>
                  <linearGradient id="jamBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0d9488" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.75} />
                  </linearGradient>
                  <linearGradient id="karaokeBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#fbbf24" stopOpacity={0.75} />
                  </linearGradient>
                  <linearGradient id="recordingBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity={0.75} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />

                <XAxis
                  dataKey="dayLabel"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: "#CBD5E1" }}
                  interval="preserveStartEnd"
                />

                <YAxis
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickFormatter={(val) => `₹${val}`}
                />

                <Tooltip content={<CustomBarTooltip />} cursor={{ fill: "rgba(15, 23, 42, 0.04)" }} />

                {chartMode === "stacked" ? (
                  <>
                    <Bar
                      dataKey="jamRevenue"
                      name="Jam Sessions"
                      stackId="income"
                      fill="url(#jamBarGradient)"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="karaokeRevenue"
                      name="Karaoke Sessions"
                      stackId="income"
                      fill="url(#karaokeBarGradient)"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="recordingRevenue"
                      name="Recording Sessions"
                      stackId="income"
                      fill="url(#recordingBarGradient)"
                      radius={[4, 4, 0, 0]}
                    />
                  </>
                ) : (
                  <Bar
                    dataKey="totalRevenue"
                    name="Daily Income"
                    fill="url(#totalBarGradient)"
                    radius={[5, 5, 0, 0]}
                  >
                    {dailyIncomeData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.isToday ? "#4f46e5" : "url(#totalBarGradient)"}
                      />
                    ))}
                  </Bar>
                )}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Legend & Color Key */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-2 border-t border-slate-200 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {chartMode === "stacked" ? (
              <>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded bg-teal-600" />
                  <span className="text-slate-700 font-medium">
                    Jam (<span className="font-mono">₹{jamBreakdown.revenue.toLocaleString()}</span>)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded bg-amber-500" />
                  <span className="text-slate-700 font-medium">
                    Karaoke (<span className="font-mono">₹{karaokeBreakdown.revenue.toLocaleString()}</span>)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded bg-indigo-600" />
                  <span className="text-slate-700 font-medium">
                    Recording (<span className="font-mono">₹{recordingBreakdown.revenue.toLocaleString()}</span>)
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <div className="h-3 w-3 rounded bg-teal-600" />
                <span className="text-slate-700 font-medium">Consolidated Daily Earning</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600 inline-block" />
              <span>Today Highlighted</span>
            </span>
          </div>
        </div>
      </div>

      {/* LOWER SECTION: STATS ROW, DONUT BREAKDOWN & QUICK SHARE PANEL */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT COLUMN: KPI STATS & DONUT */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500">Total Revenue</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 font-mono tabular-nums block">
                  ₹{totalRevenue.toLocaleString()}
                </span>
                <span className="text-[11px] text-teal-700 font-medium flex items-center gap-1 mt-1">
                  <TrendingUp className="h-3 w-3" /> Month Total
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500">Soundcheck Hrs</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 font-mono tabular-nums block">
                  {totalHours}h
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">Active studio load</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500">Active Sessions</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 font-mono tabular-nums block">
                  {totalSessions}
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">Confirmed bookings</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500">Average Yield</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 font-mono tabular-nums block">
                  ₹{avgHourlyRate}
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">Weighted ₹/hr</span>
              </div>
            </div>
          </div>

          {/* ADVANCE & BALANCE TRACKING STRIP */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="bg-white border border-emerald-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-semibold text-emerald-700">Advance Paid</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums block">
                  ₹{totalAdvancePaid.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">
                  {advanceBookingsCount} session{advanceBookingsCount !== 1 ? "s" : ""} with advance
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-semibold text-slate-600">Balance After Advance</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 font-mono tabular-nums block">
                  ₹{totalRemainingBalance.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">
                  Total less advance received
                </span>
              </div>
            </div>

            <div className="bg-white border border-amber-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-semibold text-amber-800">Pending to Collect</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-amber-700 font-mono tabular-nums block">
                  ₹{pendingToCollect.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">
                  Upcoming &amp; live sessions
                </span>
              </div>
            </div>
          </div>

          {/* DONUT SUMMARY & SPLIT METRICS */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col md:flex-row items-center gap-6 justify-between">
            <div className="space-y-3.5 w-full md:max-w-xs">
              <div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight">Revenue Mix Split</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {formatMonthTitle(selectedMonth)} category distribution
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                {breakdowns.map((b) => {
                  const colors = {
                    Jam: "bg-teal-600",
                    Karaoke: "bg-amber-500",
                    Recording: "bg-indigo-600"
                  };
                  return (
                    <div key={b.type} className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`h-2.5 w-2.5 rounded-full ${colors[b.type]}`} />
                        <span className="text-slate-700 font-medium">{b.type} Session</span>
                      </div>
                      <span className="font-mono text-slate-600 font-semibold tabular-nums">
                        {b.percentage.toFixed(1)}% (₹{b.revenue.toLocaleString()})
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* SVG DONUT CHART */}
            <div className="relative h-44 w-44 flex items-center justify-center shrink-0">
              <svg width="100%" height="100%" viewBox="0 0 160 160" className="transform -rotate-90">
                <defs>
                  <linearGradient id="tealDonutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#14b8a6" />
                    <stop offset="100%" stopColor="#0d9488" />
                  </linearGradient>
                  <linearGradient id="amberDonutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fbbf24" />
                    <stop offset="100%" stopColor="#d97706" />
                  </linearGradient>
                  <linearGradient id="indigoDonutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#6366f1" />
                    <stop offset="100%" stopColor="#4f46e5" />
                  </linearGradient>
                </defs>

                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="transparent"
                  stroke="#E2E8F0"
                  strokeWidth={strokeWidth}
                />

                {totalRevenue > 0 &&
                  chartSegments.map((segment) => {
                    if (segment.percentage === 0) return null;
                    return (
                      <circle
                        key={segment.type}
                        cx="80"
                        cy="80"
                        r={radius}
                        fill="transparent"
                        stroke={segment.gradient}
                        strokeWidth={strokeWidth}
                        strokeDasharray={segment.strokeDasharray}
                        strokeDashoffset={segment.strokeDashoffset}
                        strokeLinecap="round"
                        className="transition-all duration-700 origin-center"
                      />
                    );
                  })}
              </svg>

              {/* Inner text metric */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  Earned
                </span>
                <span className="text-lg font-extrabold font-mono text-slate-900 mt-0.5 tabular-nums">
                  ₹{totalRevenue.toLocaleString()}
                </span>
                <span className="text-[10px] text-teal-700 font-medium truncate max-w-full">
                  {formatMonthTitle(selectedMonth)}
                </span>
              </div>
            </div>
          </div>

          {/* DETAILED CATEGORY LIST */}
          <div className="space-y-3">
            {breakdowns.map((b) => {
              const barColors = {
                Jam: "bg-teal-600",
                Karaoke: "bg-amber-500",
                Recording: "bg-indigo-600"
              };

              return (
                <div
                  key={b.type}
                  className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center justify-between gap-4"
                >
                  <div className="flex-1 space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-900">{b.type} Sessions</span>
                      <span className="text-slate-600 font-mono tabular-nums">
                        ₹{b.revenue.toLocaleString()} ({b.percentage.toFixed(0)}%)
                      </span>
                    </div>

                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColors[b.type]}`}
                        style={{ width: `${b.percentage}%` }}
                      />
                    </div>

                    <div className="flex justify-between items-center text-[11px] text-slate-500">
                      <span>
                        Bookings: <strong className="text-slate-800">{b.count}</strong>
                      </span>
                      <span>
                        Hours: <strong className="text-slate-800">{b.hoursCount}h</strong>
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0 pl-3 border-l border-slate-200">
                    <span className="text-[11px] text-slate-500 block">Avg Yield</span>
                    <span className="text-sm font-bold text-slate-900 font-mono mt-0.5 block tabular-nums">
                      ₹{b.count > 0 ? Math.round(b.revenue / b.count).toLocaleString() : 0}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: DIRECT SHARE & DISPATCH CONTROLLER */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col justify-between flex-1">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 bg-teal-50 rounded-xl flex items-center justify-center border border-teal-200 shrink-0">
                  <Share2 className="h-5 w-5 text-teal-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                    Share Analytics via Email
                  </h3>
                  <span className="text-xs text-slate-500 block">
                    Export entire month bookings, timings &amp; financials
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                Generates a verified, itemized analytical statement of all sessions, clients, time slots, and income for{" "}
                <strong className="text-slate-900">{formatMonthTitle(selectedMonth)}</strong> and dispatches it via Gmail:
              </p>

              <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl flex items-center gap-3 mb-4 text-left">
                <MailPlus className="h-5 w-5 text-teal-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <span className="text-[11px] text-slate-500 font-medium block">
                    Designated Email Recipients
                  </span>
                  <span
                    className="text-xs text-slate-900 font-mono font-semibold block truncate"
                    title={recipientEmail}
                  >
                    {recipientEmail}
                  </span>
                </div>
              </div>

              {/* Monthly Ledger Snapshot preview */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 mb-4 font-mono text-xs text-left">
                <div className="flex justify-between text-slate-500 pb-1.5 border-b border-slate-200 text-[11px]">
                  <span>Month: {selectedMonth}</span>
                  <span className="text-teal-700 font-semibold">{monthBookings.length} Records</span>
                </div>
                <div className="space-y-1 text-slate-700 max-h-40 overflow-y-auto pr-1">
                  {monthBookings.length === 0 ? (
                    <div className="text-slate-400 py-2 font-sans text-xs">
                      No bookings logged for this month.
                    </div>
                  ) : (
                    monthBookings.slice(0, 5).map((b) => (
                      <div
                        key={b.id}
                        className="flex justify-between items-center text-[11px] py-1 border-b border-slate-200/70 gap-2"
                      >
                        <span className="truncate max-w-32 text-slate-900 font-sans font-semibold">
                          {b.clientName}
                        </span>
                        <span className="text-slate-500 shrink-0">
                          {b.date.slice(5)} &bull; {b.hours}h
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                          {(b.advancePaid || 0) > 0 && (
                            <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-semibold">
                              Adv ₹{b.advancePaid}
                            </span>
                          )}
                          <span className="text-slate-900 font-bold">₹{b.totalAmount}</span>
                        </div>
                      </div>
                    ))
                  )}
                  {monthBookings.length > 5 && (
                    <div className="text-[11px] text-teal-700 font-sans font-medium text-center pt-1">
                      + {monthBookings.length - 5} more sessions included in export
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={handleShareAnalytics}
                disabled={isSharing}
                className="w-full cursor-pointer bg-teal-600 hover:bg-teal-700 text-white py-2.5 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-60"
              >
                {isSharing ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Sending Statement via Gmail...</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" />
                    <span>Share Monthly Analytics to Email</span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="cursor-pointer bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  {isCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{isCopied ? "Copied" : "Copy Text"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCSV}
                  className="cursor-pointer bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download CSV</span>
                </button>
              </div>

              {shareSuccess && (
                <div className="p-3 bg-emerald-50 text-emerald-800 text-xs border border-emerald-200 rounded-xl flex items-center gap-2 animate-fadeIn text-left">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  <div>
                    <span className="font-bold block">Monthly statement dispatched!</span>
                    <span className="text-[11px] text-emerald-700 block">
                      Sent to <strong className="text-emerald-900">{recipientEmail}</strong> and logged in timeline.
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

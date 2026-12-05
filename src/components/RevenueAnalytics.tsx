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
  X,
  Upload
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
import { getStartTimeSortKey } from "../services/bookingImportParser";

interface RevenueAnalyticsProps {
  bookings: Booking[];
  onSendEmailLog: (log: EmailLog) => void;
  userEmail: string;
  onWorkspaceTokenChange?: (connected: boolean) => void;
  isDarkMode?: boolean;
  onOpenImport?: () => void;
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

function toLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseLocalISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function getMondayISO(dateStr: string): string {
  const d = parseLocalISO(dateStr);
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return toLocalISO(d);
}

function addDaysISO(dateStr: string, days: number): string {
  const d = parseLocalISO(dateStr);
  d.setDate(d.getDate() + days);
  return toLocalISO(d);
}

function formatWeekRangeTitle(weekStartISO: string): string {
  try {
    const start = parseLocalISO(weekStartISO);
    const end = parseLocalISO(addDaysISO(weekStartISO, 6));
    const sameYear = start.getFullYear() === end.getFullYear();
    const startStr = start.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      ...(sameYear ? {} : { year: "numeric" })
    });
    const endStr = end.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
    return `${startStr} – ${endStr}`;
  } catch {
    return weekStartISO;
  }
}

export default function RevenueAnalytics({
  bookings,
  onSendEmailLog,
  onWorkspaceTokenChange,
  isDarkMode = false,
  onOpenImport
}: RevenueAnalyticsProps) {
  const [viewMode, setViewMode] = useState<"weekly" | "monthly">("weekly");
  const [chartMode, setChartMode] = useState<"stacked" | "total">("stacked");

  // Share Analytics Modal & Dispatch States
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState(ALLOWED_ADMIN_EMAILS.join(", "));
  const [isSharing, setIsSharing] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [shareProgressMsg, setShareProgressMsg] = useState<string>("");

  // Today's real local ISO date (YYYY-MM-DD)
  const todayStr = useMemo(() => toLocalISO(new Date()), []);
  const currentWeekMonday = useMemo(() => getMondayISO(todayStr), [todayStr]);

  // Selected Month (YYYY-MM)
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    if (bookings.length > 0) {
      const sorted = [...bookings].sort((a, b) => b.date.localeCompare(a.date));
      return sorted[0].date.slice(0, 7);
    }
    return toLocalISO(new Date()).slice(0, 7);
  });

  // Selected Week Start (Monday YYYY-MM-DD)
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(() => getMondayISO(toLocalISO(new Date())));
  const selectedWeekEnd = useMemo(() => addDaysISO(selectedWeekStart, 6), [selectedWeekStart]);

  const formatMonthTitle = (monthStr: string) => {
    try {
      const [y, m] = monthStr.split("-").map(Number);
      const d = new Date(y, m - 1, 1);
      return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    } catch {
      return monthStr;
    }
  };

  const activePeriodTitle =
    viewMode === "weekly" ? formatWeekRangeTitle(selectedWeekStart) : formatMonthTitle(selectedMonth);
  const periodNoun = viewMode === "weekly" ? "Weekly" : "Monthly";
  const periodShortNoun = viewMode === "weekly" ? "Week" : "Month";

  // Filter & chronologically sort bookings for active Weekly or Monthly period
  const periodBookings = useMemo(() => {
    const filtered =
      viewMode === "weekly"
        ? bookings.filter((b) => b.date && b.date >= selectedWeekStart && b.date <= selectedWeekEnd)
        : bookings.filter((b) => b.date && b.date.startsWith(selectedMonth));

    return [...filtered].sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return getStartTimeSortKey(a.timeSlot) - getStartTimeSortKey(b.timeSlot);
    });
  }, [bookings, viewMode, selectedWeekStart, selectedWeekEnd, selectedMonth]);

  // Compute period stats
  const totalRevenue = useMemo(() => {
    return periodBookings.reduce((sum, b) => {
      return b.status !== "Cancelled" ? sum + b.totalAmount : sum;
    }, 0);
  }, [periodBookings]);

  const totalSessions = useMemo(() => {
    return periodBookings.filter((b) => b.status !== "Cancelled").length;
  }, [periodBookings]);

  const totalHours = useMemo(() => {
    return periodBookings
      .filter((b) => b.status !== "Cancelled")
      .reduce((sum, b) => sum + b.hours, 0);
  }, [periodBookings]);

  const totalAdvancePaid = useMemo(() => {
    return periodBookings.reduce((sum, b) => {
      if (b.status === "Cancelled") return sum;
      return sum + Math.max(0, b.advancePaid || 0);
    }, 0);
  }, [periodBookings]);

  const advanceBookingsCount = useMemo(() => {
    return periodBookings.filter((b) => b.status !== "Cancelled" && (b.advancePaid || 0) > 0).length;
  }, [periodBookings]);

  const totalRemainingBalance = useMemo(() => {
    return periodBookings.reduce((sum, b) => {
      if (b.status === "Cancelled") return sum;
      const adv = Math.max(0, b.advancePaid || 0);
      return sum + Math.max(0, b.totalAmount - adv);
    }, 0);
  }, [periodBookings]);

  const pendingToCollect = useMemo(() => {
    return periodBookings.reduce((sum, b) => {
      if (b.status === "Cancelled" || b.status === "Completed") return sum;
      const adv = Math.max(0, b.advancePaid || 0);
      return sum + Math.max(0, b.totalAmount - adv);
    }, 0);
  }, [periodBookings]);

  const avgHourlyRate = totalHours > 0 ? Math.round(totalRevenue / totalHours) : 0;

  // Compute Daily Income bars for either 7-day Week (Mon–Sun) or full Month
  const dailyIncomeData: DailyIncomeItem[] = useMemo(() => {
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    if (viewMode === "weekly") {
      const daysList: DailyIncomeItem[] = [];
      for (let i = 0; i < 7; i++) {
        const fullDate = addDaysISO(selectedWeekStart, i);
        const dateObj = parseLocalISO(fullDate);
        const dayOfWeek = dayNames[dateObj.getDay()];
        const dayNum = dateObj.getDate();

        const dayBookings = periodBookings.filter(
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
          dayNumber: dayNum,
          dayLabel: `${dayOfWeek} ${String(dayNum).padStart(2, "0")}`,
          fullDate,
          dayOfWeek,
          totalRevenue: dayTotalRevenue,
          jamRevenue: dayJamRevenue,
          karaokeRevenue: dayKaraokeRevenue,
          recordingRevenue: dayRecordingRevenue,
          bookingCount: dayBookings.length,
          totalHours: dayHours,
          isToday: fullDate === todayStr
        });
      }
      return daysList;
    }

    if (!selectedMonth || selectedMonth.length !== 7) return [];

    const [yearStr, monthStr] = selectedMonth.split("-");
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);

    const daysInMonth = new Date(year, month, 0).getDate();
    const daysList: DailyIncomeItem[] = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dayPad = String(d).padStart(2, "0");
      const fullDate = `${selectedMonth}-${dayPad}`;
      const dateObj = new Date(year, month - 1, d);
      const dayOfWeek = dayNames[dateObj.getDay()];

      const dayBookings = periodBookings.filter(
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
        isToday: fullDate === todayStr
      });
    }

    return daysList;
  }, [viewMode, selectedWeekStart, selectedMonth, periodBookings, todayStr]);

  // Daily statistics metrics
  const dailyStats = useMemo(() => {
    let peakDay: DailyIncomeItem | null = null;
    let activeDaysCount = 0;

    dailyIncomeData.forEach((day) => {
      if (day.totalRevenue > 0) {
        activeDaysCount++;
        if (!peakDay || day.totalRevenue > peakDay.totalRevenue) {
          peakDay = day;
        }
      }
    });

    const todayIncome = bookings
      .filter((b) => b.date === todayStr && b.status !== "Cancelled")
      .reduce((sum, b) => sum + b.totalAmount, 0);

    const avgDailyIncome = activeDaysCount > 0 ? Math.round(totalRevenue / activeDaysCount) : 0;

    return {
      peakDay,
      activeDaysCount,
      todayIncome,
      avgDailyIncome
    };
  }, [dailyIncomeData, totalRevenue, bookings, todayStr]);

  // Breakdown by type
  const getBreakdownByType = (type: BookingType) => {
    const typeBookings = periodBookings.filter((b) => b.type === type && b.status !== "Cancelled");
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

  // Period navigation helpers
  const handlePrevPeriod = () => {
    if (viewMode === "weekly") {
      setSelectedWeekStart((prev) => addDaysISO(prev, -7));
      return;
    }
    const [y, m] = selectedMonth.split("-").map(Number);
    const prevDate = new Date(y, m - 2, 1);
    setSelectedMonth(`${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`);
  };

  const handleNextPeriod = () => {
    if (viewMode === "weekly") {
      setSelectedWeekStart((prev) => addDaysISO(prev, 7));
      return;
    }
    const [y, m] = selectedMonth.split("-").map(Number);
    const nextDate = new Date(y, m, 1);
    setSelectedMonth(`${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}`);
  };

  const handleJumpCurrentPeriod = () => {
    if (viewMode === "weekly") {
      setSelectedWeekStart(currentWeekMonday);
    } else {
      setSelectedMonth(todayStr.slice(0, 7));
    }
  };

  const isCurrentPeriod =
    viewMode === "weekly"
      ? selectedWeekStart === currentWeekMonday
      : selectedMonth === todayStr.slice(0, 7);

  // Compile Comprehensive Weekly or Monthly Financial Audit Report
  const generateAuditReport = () => {
    const sortedBookings = [...periodBookings].sort(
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

    let dailySummaryBlock = "";
    if (viewMode === "weekly") {
      dailySummaryBlock = `\n2. DAY-BY-DAY WEEKLY BREAKDOWN (${selectedWeekStart} to ${selectedWeekEnd}):\n------------------------------------------------------------\n${dailyIncomeData
        .map(
          (d) =>
            `• ${d.dayOfWeek} (${d.fullDate}): ₹${d.totalRevenue.toLocaleString()} (${d.bookingCount} session${
              d.bookingCount !== 1 ? "s" : ""
            }, ${d.totalHours}h)`
        )
        .join("\n")}\n`;
    }

    const reportBody = `
============================================================
JAM JUNCTION - OFFICIAL ${periodNoun.toUpperCase()} FINANCIAL ANALYTICS
Statement for: ${activePeriodTitle.toUpperCase()}${
      viewMode === "weekly" ? ` (${selectedWeekStart} to ${selectedWeekEnd})` : ""
    }
Generated on: ${new Date().toLocaleString()}
Domain: jamjunction.me
Recipients: ${recipientEmail}
============================================================

1. CONSOLIDATED ${periodNoun.toUpperCase()} FINANCIAL SUMMARY:
------------------------------------------------------------
• Total ${periodNoun} Revenue: ₹${totalRevenue.toLocaleString()}
• Total Advance Paid: ₹${totalAdvancePaid.toLocaleString()} (${advanceBookingsCount} session${advanceBookingsCount !== 1 ? "s" : ""})
• Total Remaining Balance: ₹${totalRemainingBalance.toLocaleString()} (Pending on active/upcoming: ₹${pendingToCollect.toLocaleString()})
• Total Completed/Active Sessions: ${totalSessions}
• Total Studio Soundcheck Hours: ${totalHours} hrs
• Average Hourly Studio Yield: ₹${avgHourlyRate}/hr
• Active Operating Days: ${dailyStats.activeDaysCount} of ${dailyIncomeData.length} Days
• Daily Average Revenue: ₹${dailyStats.avgDailyIncome.toLocaleString()}/day
• Highest Single Day Yield: ${
      dailyStats.peakDay
        ? `₹${dailyStats.peakDay.totalRevenue.toLocaleString()} on ${dailyStats.peakDay.fullDate} (${dailyStats.peakDay.bookingCount} sessions)`
        : "None"
    }
${dailySummaryBlock}
${viewMode === "weekly" ? "3" : "2"}. SESSION CATEGORY BREAKDOWN:
------------------------------------------------------------
• Jam Sessions:
  Count: ${jamBreakdown.count} | Hours: ${jamBreakdown.hoursCount}h | Yield: ₹${jamBreakdown.revenue.toLocaleString()} (${jamBreakdown.percentage.toFixed(1)}%)
• Karaoke Sessions:
  Count: ${karaokeBreakdown.count} | Hours: ${karaokeBreakdown.hoursCount}h | Yield: ₹${karaokeBreakdown.revenue.toLocaleString()} (${karaokeBreakdown.percentage.toFixed(1)}%)
• Recording Sessions:
  Count: ${recordingBreakdown.count} | Hours: ${recordingBreakdown.hoursCount}h | Yield: ₹${recordingBreakdown.revenue.toLocaleString()} (${recordingBreakdown.percentage.toFixed(1)}%)

${viewMode === "weekly" ? "4" : "3"}. COMPREHENSIVE BOOKINGS LEDGER (${periodBookings.length} Total Records):
------------------------------------------------------------
${bookingRowsText.trim() || "No bookings recorded for this period."}

============================================================
Audit record compiled from JAM JUNCTION Cloud Firestore database.
Shared across all authorized studio email IDs.
============================================================
`;
    return reportBody.trim();
  };

  // Dispatch full Weekly or Monthly analytics report via real Gmail API to all authorized studio accounts
  const handleShareAnalytics = async () => {
    if (isSharing) return;
    setIsSharing(true);
    setShareSuccess(false);
    setShareProgressMsg(
      `Sending ${periodNoun.toLowerCase()} revenue report via Gmail to all authorized studio accounts...`
    );

    const reportText = generateAuditReport();
    const mailId = "report_" + Date.now() + "_" + Math.random().toString(36).substring(2, 8);
    const recipientsList = recipientEmail
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const finalRecipients = recipientsList.length > 0 ? recipientsList : [...ALLOWED_ADMIN_EMAILS];
    const recipientsLabel = finalRecipients.join(", ");
    const subject =
      viewMode === "weekly"
        ? `📊 JAM JUNCTION - Weekly Revenue Analysis (${activePeriodTitle})`
        : `📊 JAM JUNCTION - ${activePeriodTitle} Monthly Financial & Bookings Statement`;

    let status: "sent" | "failed" = "sent";
    let errorDetail = "";

    try {
      await sendCustomEmailViaGmail({
        to: finalRecipients,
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
      setShareProgressMsg(`✓ ${periodNoun} statement sent via Gmail to ${recipientsLabel}`);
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
    const text = generateAuditReport();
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
    const rows = periodBookings.map((b) => {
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
      `"TOTAL (${periodNoun} Active/Completed)"`,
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

    const csvString =
      "\uFEFF" +
      [headers.join(","), ...rows.map((r) => r.join(",")), summaryRow.join(",")].join("\n");
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      viewMode === "weekly"
        ? `THE_JAM_JUNCTION_Weekly_Report_${selectedWeekStart}_to_${selectedWeekEnd}.csv`
        : `THE_JAM_JUNCTION_Monthly_Report_${selectedMonth}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Recharts Dual-Theme Tooltip
  const CustomBarTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data: DailyIncomeItem = payload[0].payload;
      return (
        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl text-left min-w-48 animate-fadeIn">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-slate-800 gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">
              {data.fullDate} ({data.dayOfWeek})
            </span>
            {data.isToday && (
              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 font-semibold">
                Today
              </span>
            )}
          </div>

          <div className="mb-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Total Day Income</span>
            <span className="text-lg font-extrabold text-slate-900 dark:text-white font-mono tabular-nums">
              ₹{data.totalRevenue.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono block mt-0.5">
              {data.bookingCount} session{data.bookingCount !== 1 ? "s" : ""} &bull; {data.totalHours}h booked
            </span>
          </div>

          {data.totalRevenue > 0 && (
            <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-mono">
              {data.jamRevenue > 0 && (
                <div className="flex justify-between items-center text-teal-700 dark:text-teal-400">
                  <span>Jam</span>
                  <span className="font-bold">₹{data.jamRevenue.toLocaleString()}</span>
                </div>
              )}
              {data.karaokeRevenue > 0 && (
                <div className="flex justify-between items-center text-amber-700 dark:text-amber-400">
                  <span>Karaoke</span>
                  <span className="font-bold">₹{data.karaokeRevenue.toLocaleString()}</span>
                </div>
              )}
              {data.recordingRevenue > 0 && (
                <div className="flex justify-between items-center text-indigo-700 dark:text-indigo-400">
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

  const gridStroke = isDarkMode ? "#1E293B" : "#E2E8F0";
  const axisStroke = isDarkMode ? "#94A3B8" : "#64748B";
  const axisLineStroke = isDarkMode ? "#334155" : "#CBD5E1";
  const tooltipCursorFill = isDarkMode ? "rgba(148, 163, 184, 0.08)" : "rgba(15, 23, 42, 0.04)";
  const donutTrackStroke = isDarkMode ? "#1E293B" : "#E2E8F0";

  return (
    <div className="space-y-5 relative z-10">
      {/* TOP HEADER CONTROLS */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col gap-4 transition-colors">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 w-full lg:w-auto">
            <div className="h-10 w-10 bg-teal-50 dark:bg-teal-950/70 rounded-xl flex items-center justify-center border border-teal-200 dark:border-teal-800 shrink-0">
              <BarChart3 className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Revenue Analytics &amp; {periodNoun} Income
                </h2>
                <span className="text-[11px] bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 px-2 py-0.5 rounded-md font-semibold">
                  {activePeriodTitle}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Weekly &amp; monthly revenue breakdown with Gmail reporting to all authorized studio IDs
              </p>
            </div>
          </div>

          {/* Weekly / Monthly Segmented Switcher */}
          <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setViewMode("weekly")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === "weekly"
                  ? "bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs ring-1 ring-slate-200 dark:ring-slate-700"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Weekly View
            </button>
            <button
              type="button"
              onClick={() => setViewMode("monthly")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === "monthly"
                  ? "bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs ring-1 ring-slate-200 dark:ring-slate-700"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Monthly View
            </button>
          </div>
        </div>

        {/* Period Picker Row + Quick Share CTA */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 rounded-xl">
              <button
                type="button"
                onClick={handlePrevPeriod}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                title={viewMode === "weekly" ? "Previous Week" : "Previous Month"}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {viewMode === "weekly" ? (
                <div className="flex items-center gap-2 px-2 font-mono text-xs">
                  <CalendarDays className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span className="text-slate-900 dark:text-white font-bold whitespace-nowrap">
                    {activePeriodTitle}
                  </span>
                  <input
                    type="date"
                    aria-label="Jump to week containing date"
                    value={selectedWeekStart}
                    onChange={(e) => e.target.value && setSelectedWeekStart(getMondayISO(e.target.value))}
                    className="w-6 bg-transparent text-slate-500 dark:text-slate-400 focus:outline-none cursor-pointer text-xs"
                    title="Pick any date to jump to that week"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-2 font-mono text-xs">
                  <CalendarDays className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                    className="bg-transparent text-slate-900 dark:text-white font-bold focus:outline-none cursor-pointer text-xs"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={handleNextPeriod}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                title={viewMode === "weekly" ? "Next Week" : "Next Month"}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleJumpCurrentPeriod}
              className={`text-xs px-3 py-2 rounded-xl border font-semibold transition-colors cursor-pointer ${
                isCurrentPeriod
                  ? "bg-teal-50 dark:bg-teal-950/70 border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-300"
                  : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-700"
              }`}
            >
              {viewMode === "weekly" ? "This Week" : "Current Month"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="cursor-pointer bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                <span>Import Excel</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsShareModalOpen(true)}
              className="cursor-pointer bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold px-4 py-2 rounded-xl shadow-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Email {periodNoun} Report</span>
            </button>
          </div>
        </div>
      </div>

      {/* SHARE ANALYTICS MODAL OVERLAY */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 dark:bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-7 max-w-2xl w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-5 relative max-h-[90vh] overflow-y-auto text-left">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200 dark:border-slate-800 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0">
                  <Share2 className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate">
                    Share {periodNoun} Analytics &amp; Booking Ledger
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Consolidated report for{" "}
                    <strong className="text-teal-700 dark:text-teal-400">{activePeriodTitle}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Period Toggle inside Modal */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Report Scope</span>
              <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setViewMode("weekly")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    viewMode === "weekly"
                      ? "bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Weekly
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("monthly")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    viewMode === "monthly"
                      ? "bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Monthly
                </button>
              </div>
            </div>

            {/* Recipient Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Authorized Email Recipients ({ALLOWED_ADMIN_EMAILS.length} studio IDs)
                </label>
                {recipientEmail !== ALLOWED_ADMIN_EMAILS.join(", ") && (
                  <button
                    type="button"
                    onClick={() => setRecipientEmail(ALLOWED_ADMIN_EMAILS.join(", "))}
                    className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Reset to all authorized IDs
                  </button>
                )}
              </div>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-teal-600 dark:text-teal-400" />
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
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-mono text-xs">
              <div>
                <span className="text-[11px] font-sans text-slate-500 dark:text-slate-400 block">Total Revenue</span>
                <span className="text-base font-bold text-teal-700 dark:text-teal-400 mt-0.5 block tabular-nums">
                  ₹{totalRevenue.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-sans text-slate-500 dark:text-slate-400 block">Advance Paid</span>
                <span className="text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 block tabular-nums">
                  ₹{totalAdvancePaid.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-sans text-slate-500 dark:text-slate-400 block">Remaining Balance</span>
                <span className="text-base font-bold text-amber-700 dark:text-amber-400 mt-0.5 block tabular-nums">
                  ₹{totalRemainingBalance.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-sans text-slate-500 dark:text-slate-400 block">Total Bookings</span>
                <span className="text-base font-bold text-slate-900 dark:text-white mt-0.5 block tabular-nums">
                  {totalSessions}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-sans text-slate-500 dark:text-slate-400 block">Soundcheck Hrs</span>
                <span className="text-base font-bold text-slate-900 dark:text-white mt-0.5 block tabular-nums">
                  {totalHours}h
                </span>
              </div>
              <div>
                <span className="text-[11px] font-sans text-slate-500 dark:text-slate-400 block">Average Yield</span>
                <span className="text-base font-bold text-indigo-700 dark:text-indigo-400 mt-0.5 block tabular-nums">
                  ₹{avgHourlyRate}/hr
                </span>
              </div>
            </div>

            {/* Report Content Preview Box */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300 font-medium">
                  Statement Preview ({periodBookings.length} Bookings Included)
                </span>
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  {isCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{isCopied ? "Copied!" : "Copy Text"}</span>
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-200 max-h-52 overflow-y-auto whitespace-pre-wrap leading-relaxed select-text">
                {generateAuditReport()}
              </div>
            </div>

            {/* Status Feedback */}
            {shareProgressMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 animate-fadeIn ${
                  shareSuccess
                    ? "bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                    : "bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200"
                }`}
              >
                {shareSuccess ? (
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <RefreshCw className={`h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 ${isSharing ? "animate-spin" : ""}`} />
                )}
                <span>{shareProgressMsg}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleDownloadCSV}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export {periodNoun} CSV</span>
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(false)}
                  className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={handleShareAnalytics}
                  disabled={isSharing}
                  className="flex-1 sm:flex-none cursor-pointer bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold px-5 py-2 rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  {isSharing ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Send {periodNoun} via Gmail</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DAILY INCOME RECHARTS BAR CHART PANEL */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm transition-colors">
        {/* Chart Header & Mode Toggles */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 mb-5">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
              {viewMode === "weekly" ? "Weekly" : "Daily"} Income Breakdown ({activePeriodTitle})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Hover or tap any day bar to inspect session payouts and hours booked
            </p>
          </div>

          {/* Visualization Mode Segmented Control */}
          <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setChartMode("stacked")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                chartMode === "stacked"
                  ? "bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs ring-1 ring-slate-200 dark:ring-slate-700"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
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
                  ? "bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs ring-1 ring-slate-200 dark:ring-slate-700"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5 shrink-0" />
              <span>Total</span>
            </button>
          </div>
        </div>

        {/* Daily Stats KPI Cards Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Today&apos;s Income</span>
            <div className="mt-1">
              <span className="text-xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums block">
                ₹{dailyStats.todayIncome.toLocaleString()}
              </span>
              <span className="text-[11px] text-teal-700 dark:text-teal-400 font-mono mt-0.5 block">
                {todayStr}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{periodShortNoun} Peak Day</span>
            <div className="mt-1">
              <span className="text-xl font-extrabold text-teal-700 dark:text-teal-400 font-mono tabular-nums block">
                {dailyStats.peakDay ? `₹${dailyStats.peakDay.totalRevenue.toLocaleString()}` : "₹0"}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5 block truncate">
                {dailyStats.peakDay
                  ? `${dailyStats.peakDay.fullDate} (${dailyStats.peakDay.bookingCount} slots)`
                  : "No bookings"}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Studio Days</span>
            <div className="mt-1">
              <span className="text-xl font-extrabold text-indigo-700 dark:text-indigo-400 font-mono tabular-nums block">
                {dailyStats.activeDaysCount} / {dailyIncomeData.length}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                {((dailyStats.activeDaysCount / Math.max(dailyIncomeData.length, 1)) * 100).toFixed(0)}% {periodShortNoun.toLowerCase()} occupancy
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Daily Avg Yield</span>
            <div className="mt-1">
              <span className="text-xl font-extrabold text-amber-700 dark:text-amber-400 font-mono tabular-nums block">
                ₹{dailyStats.avgDailyIncome.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">Per operating day</span>
            </div>
          </div>
        </div>

        {/* The Recharts Bar Chart Container */}
        <div className="w-full h-72 sm:h-80 relative">
          {dailyIncomeData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-slate-500 dark:text-slate-400 text-xs">
              No data available for {activePeriodTitle}.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailyIncomeData}
                margin={{ top: 12, right: 10, left: -10, bottom: 5 }}
              >
                <defs>
                  <linearGradient id="totalBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={isDarkMode ? "#2dd4bf" : "#0d9488"} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={isDarkMode ? "#0d9488" : "#14b8a6"} stopOpacity={0.65} />
                  </linearGradient>
                  <linearGradient id="jamBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={isDarkMode ? "#2dd4bf" : "#0d9488"} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={isDarkMode ? "#0d9488" : "#14b8a6"} stopOpacity={0.75} />
                  </linearGradient>
                  <linearGradient id="karaokeBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#fbbf24" stopOpacity={0.75} />
                  </linearGradient>
                  <linearGradient id="recordingBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={isDarkMode ? "#818cf8" : "#4f46e5"} stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity={0.75} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />

                <XAxis
                  dataKey="dayLabel"
                  stroke={axisStroke}
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: axisLineStroke }}
                  interval={viewMode === "weekly" ? 0 : "preserveStartEnd"}
                />

                <YAxis
                  stroke={axisStroke}
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: axisLineStroke }}
                  tickFormatter={(val) => `₹${val}`}
                />

                <Tooltip content={<CustomBarTooltip />} cursor={{ fill: tooltipCursorFill }} />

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
                        fill={
                          entry.isToday
                            ? isDarkMode
                              ? "#818cf8"
                              : "#4f46e5"
                            : "url(#totalBarGradient)"
                        }
                      />
                    ))}
                  </Bar>
                )}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Legend & Color Key */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {chartMode === "stacked" ? (
              <>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded bg-teal-600 dark:bg-teal-400" />
                  <span className="text-slate-700 dark:text-slate-200 font-medium">
                    Jam (<span className="font-mono">₹{jamBreakdown.revenue.toLocaleString()}</span>)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded bg-amber-500" />
                  <span className="text-slate-700 dark:text-slate-200 font-medium">
                    Karaoke (<span className="font-mono">₹{karaokeBreakdown.revenue.toLocaleString()}</span>)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded bg-indigo-600 dark:bg-indigo-400" />
                  <span className="text-slate-700 dark:text-slate-200 font-medium">
                    Recording (<span className="font-mono">₹{recordingBreakdown.revenue.toLocaleString()}</span>)
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <div className="h-3 w-3 rounded bg-teal-600 dark:bg-teal-400" />
                <span className="text-slate-700 dark:text-slate-200 font-medium">Consolidated Daily Earning</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600 dark:bg-indigo-400 inline-block" />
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
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Revenue</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums block">
                  ₹{totalRevenue.toLocaleString()}
                </span>
                <span className="text-[11px] text-teal-700 dark:text-teal-400 font-medium flex items-center gap-1 mt-1">
                  <TrendingUp className="h-3 w-3" /> {periodShortNoun} Total
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Soundcheck Hrs</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums block">
                  {totalHours}h
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">Active studio load</span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Sessions</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums block">
                  {totalSessions}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">Confirmed bookings</span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Yield</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums block">
                  ₹{avgHourlyRate}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">Weighted ₹/hr</span>
              </div>
            </div>
          </div>

          {/* ADVANCE & BALANCE TRACKING STRIP */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/70 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Advance Paid</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums block">
                  ₹{totalAdvancePaid.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">
                  {advanceBookingsCount} session{advanceBookingsCount !== 1 ? "s" : ""} with advance
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Balance After Advance</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums block">
                  ₹{totalRemainingBalance.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">
                  Total less advance received
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/70 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
              <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">Pending to Collect</span>
              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-amber-700 dark:text-amber-400 font-mono tabular-nums block">
                  ₹{pendingToCollect.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">
                  Upcoming &amp; live sessions
                </span>
              </div>
            </div>
          </div>

          {/* DONUT SUMMARY & SPLIT METRICS */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col md:flex-row items-center gap-6 justify-between">
            <div className="space-y-3.5 w-full md:max-w-xs">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Revenue Mix Split</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {activePeriodTitle} category distribution
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                {breakdowns.map((b) => {
                  const colors = {
                    Jam: "bg-teal-600 dark:bg-teal-400",
                    Karaoke: "bg-amber-500",
                    Recording: "bg-indigo-600 dark:bg-indigo-400"
                  };
                  return (
                    <div key={b.type} className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`h-2.5 w-2.5 rounded-full ${colors[b.type]}`} />
                        <span className="text-slate-700 dark:text-slate-200 font-medium">{b.type} Session</span>
                      </div>
                      <span className="font-mono text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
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
                  stroke={donutTrackStroke}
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
                <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Earned
                </span>
                <span className="text-lg font-extrabold font-mono text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  ₹{totalRevenue.toLocaleString()}
                </span>
                <span className="text-[10px] text-teal-700 dark:text-teal-400 font-medium truncate max-w-full">
                  {periodNoun}
                </span>
              </div>
            </div>
          </div>

          {/* DETAILED CATEGORY LIST */}
          <div className="space-y-3">
            {breakdowns.map((b) => {
              const barColors = {
                Jam: "bg-teal-600 dark:bg-teal-400",
                Karaoke: "bg-amber-500",
                Recording: "bg-indigo-600 dark:bg-indigo-400"
              };

              return (
                <div
                  key={b.type}
                  className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-4"
                >
                  <div className="flex-1 space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-900 dark:text-white">{b.type} Sessions</span>
                      <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                        ₹{b.revenue.toLocaleString()} ({b.percentage.toFixed(0)}%)
                      </span>
                    </div>

                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColors[b.type]}`}
                        style={{ width: `${b.percentage}%` }}
                      />
                    </div>

                    <div className="flex justify-between items-center text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        Bookings: <strong className="text-slate-800 dark:text-slate-200">{b.count}</strong>
                      </span>
                      <span>
                        Hours: <strong className="text-slate-800 dark:text-slate-200">{b.hoursCount}h</strong>
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0 pl-3 border-l border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Avg Yield</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white font-mono mt-0.5 block tabular-nums">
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col justify-between flex-1">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 bg-teal-50 dark:bg-teal-950/70 rounded-xl flex items-center justify-center border border-teal-200 dark:border-teal-800 shrink-0">
                  <Share2 className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                    Share {periodNoun} Analysis via Email
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">
                    Dispatches to all {ALLOWED_ADMIN_EMAILS.length} authorized studio email IDs
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 mb-4 leading-relaxed">
                Generates an itemized {periodNoun.toLowerCase()} revenue report with day-by-day totals, advance paid, and pending balances for{" "}
                <strong className="text-slate-900 dark:text-white">{activePeriodTitle}</strong> and emails all authorized IDs via Gmail:
              </p>

              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl flex items-center gap-3 mb-4 text-left">
                <MailPlus className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block">
                    Authorized Studio Recipients
                  </span>
                  <span
                    className="text-xs text-slate-900 dark:text-slate-100 font-mono font-semibold block truncate"
                    title={recipientEmail}
                  >
                    {recipientEmail}
                  </span>
                </div>
              </div>

              {/* Period Ledger Snapshot preview */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 mb-4 font-mono text-xs text-left">
                <div className="flex justify-between text-slate-500 dark:text-slate-400 pb-1.5 border-b border-slate-200 dark:border-slate-700 text-[11px] gap-2">
                  <span className="truncate">
                    {viewMode === "weekly"
                      ? `Week: ${selectedWeekStart} → ${selectedWeekEnd}`
                      : `Month: ${selectedMonth}`}
                  </span>
                  <span className="text-teal-700 dark:text-teal-400 font-semibold shrink-0">
                    {periodBookings.length} Records
                  </span>
                </div>
                <div className="space-y-1 text-slate-700 dark:text-slate-200 max-h-40 overflow-y-auto pr-1">
                  {periodBookings.length === 0 ? (
                    <div className="text-slate-400 dark:text-slate-500 py-2 font-sans text-xs">
                      No bookings logged for this {periodShortNoun.toLowerCase()}.
                    </div>
                  ) : (
                    periodBookings.slice(0, 5).map((b) => (
                      <div
                        key={b.id}
                        className="flex justify-between items-center text-[11px] py-1 border-b border-slate-200/70 dark:border-slate-700/70 gap-2"
                      >
                        <span className="truncate max-w-32 text-slate-900 dark:text-white font-sans font-semibold">
                          {b.clientName}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 shrink-0">
                          {b.date.slice(5)} &bull; {b.hours}h
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                          {(b.advancePaid || 0) > 0 && (
                            <span className="text-[10px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded font-semibold">
                              Adv ₹{b.advancePaid}
                            </span>
                          )}
                          <span className="text-slate-900 dark:text-white font-bold">₹{b.totalAmount}</span>
                        </div>
                      </div>
                    ))
                  )}
                  {periodBookings.length > 5 && (
                    <div className="text-[11px] text-teal-700 dark:text-teal-400 font-sans font-medium text-center pt-1">
                      + {periodBookings.length - 5} more sessions included in export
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
                className="w-full cursor-pointer bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 py-2.5 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-60"
              >
                {isSharing ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Sending {periodNoun} Report via Gmail...</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" />
                    <span>Email {periodNoun} Revenue to All Authorized IDs</span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="cursor-pointer bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  {isCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{isCopied ? "Copied" : "Copy Text"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCSV}
                  className="cursor-pointer bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download CSV</span>
                </button>
              </div>

              {shareSuccess && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-xs border border-emerald-200 dark:border-emerald-800 rounded-xl flex items-center gap-2 animate-fadeIn text-left">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-bold block">{periodNoun} statement dispatched!</span>
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">
                      Sent to <strong className="text-emerald-900 dark:text-white">{recipientEmail}</strong> and logged in timeline.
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

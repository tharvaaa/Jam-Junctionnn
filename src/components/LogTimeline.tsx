/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from "react";
import { EmailLog, Booking } from "../types";
import {
  Mail,
  Clock,
  CheckCircle2,
  Search,
  Send,
  RefreshCw,
  AlertCircle,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Music,
  Trash2,
  IndianRupee,
  Phone,
  Radio,
  MessageSquare
} from "lucide-react";
import LiveCountdown from "./LiveCountdown";
import { ALLOWED_ADMIN_EMAILS, getCachedWorkspaceToken } from "../firebase";
import { sendCustomEmailViaGmail } from "../services/googleWorkspace";

interface LogTimelineProps {
  emailLogs: EmailLog[];
  bookings?: Booking[];
  onSendEmailLog: (log: EmailLog) => void;
  supervisorEmail: string;
  onClearAllLogs: () => void;
  onUpdateBookingStatus?: (id: string, newStatus: any, updates?: Partial<Booking>) => void;
  onWorkspaceTokenChange?: (connected: boolean) => void;
}

export default function LogTimeline({
  emailLogs,
  bookings = [],
  onSendEmailLog,
  supervisorEmail,
  onClearAllLogs,
  onUpdateBookingStatus,
  onWorkspaceTokenChange
}: LogTimelineProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("All");
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [showTestConfirm, setShowTestConfirm] = useState(false);
  const [testSentMessage, setTestSentMessage] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Helper to resolve client name from log or parse from subject/body
  const getLogClientName = (log: EmailLog): string | null => {
    if (log.clientName && log.clientName.trim()) return log.clientName.trim();

    const matchEmoji = log.subject.match(/🎸\s*([^—–-]+?)\s*[—–-]/);
    if (matchEmoji && matchEmoji[1]) return matchEmoji[1].trim();

    const matchParen = log.subject.match(/\(([^)]+)\)/);
    if (matchParen && matchParen[1]) return matchParen[1].trim();

    const matchBodyName = log.body.match(/Client \/ Band Name:\s*([^\n\r]+)/);
    if (matchBodyName && matchBodyName[1]) return matchBodyName[1].trim();

    const matchHi = log.body.match(/Hi\s+([^\n\r,]+),/);
    if (matchHi && matchHi[1]) return matchHi[1].trim();

    return null;
  };

  // Helper to resolve client mobile phone number from log, body or bookings
  const getLogPhoneNumber = (log: EmailLog): string | null => {
    if (log.phoneNumber && log.phoneNumber.trim()) return log.phoneNumber.trim();

    if (bookings && bookings.length > 0) {
      if (log.bookingId) {
        const found = bookings.find((b) => b.id === log.bookingId);
        if (found?.phoneNumber) return found.phoneNumber;
      }
      const clientName = getLogClientName(log);
      if (clientName) {
        const found = bookings.find(
          (b) => b.clientName.toLowerCase() === clientName.toLowerCase() && b.phoneNumber
        );
        if (found?.phoneNumber) return found.phoneNumber;
      }
    }

    const matchBodyPhone = log.body.match(/📞\s*(?:Contact Phone|Phone Number)?:\s*([+\d\s-]{8,20})/);
    if (matchBodyPhone && matchBodyPhone[1]) return matchBodyPhone[1].trim();

    return null;
  };

  // Helper to extract amount paid from log
  const getLogAmountPaid = (log: EmailLog): string | null => {
    if (log.totalAmount !== undefined && log.totalAmount !== null) {
      return `₹${log.totalAmount.toLocaleString()}`;
    }
    const matchBody = log.body.match(/Total Bill:\s*₹?([0-9,]+)/i);
    if (matchBody && matchBody[1]) return `₹${matchBody[1]}`;

    const matchSubject = log.subject.match(/₹([0-9,]+)/);
    if (matchSubject && matchSubject[1]) return `₹${matchSubject[1]}`;

    return null;
  };

  // Filtered logs
  const filteredLogs = emailLogs.filter((log) => {
    const matchesType = typeFilter === "All" || log.type === typeFilter.toLowerCase();
    const resolvedName = getLogClientName(log) || "";
    const phone = getLogPhoneNumber(log) || "";
    const matchesSearch =
      resolvedName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      phone.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.body.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleDispatchTestAlert = async () => {
    if (isSendingTest) return;
    setIsSendingTest(true);
    setShowTestConfirm(false);
    setTestSentMessage(null);

    const recipientsStr = ALLOWED_ADMIN_EMAILS.join(", ");
    const subject = `⚡ JAM JUNCTION - Team Gmail Sync Test [${new Date().toLocaleTimeString()}]`;
    const body = `Gmail sync verification triggered by ${supervisorEmail}.\n\nAll authorized studio accounts (${recipientsStr}) are synced for JAM JUNCTION booking emails and Google Calendar invites.\n\nTimestamp: ${new Date().toISOString()}`;

    let status: "sent" | "failed" = "sent";
    let errDetail = "";

    try {
      await sendCustomEmailViaGmail({
        to: [...ALLOWED_ADMIN_EMAILS],
        subject,
        body
      });
      onWorkspaceTokenChange?.(!!getCachedWorkspaceToken());
    } catch (err: unknown) {
      status = "failed";
      errDetail = err instanceof Error ? err.message : "Gmail dispatch failed.";
      onWorkspaceTokenChange?.(!!getCachedWorkspaceToken());
    }

    const testLog: EmailLog = {
      id: "test_" + Date.now() + "_" + Math.random().toString(36).substring(2, 8),
      recipient: recipientsStr,
      clientName: "System Alert",
      subject,
      body: errDetail ? `${body}\n\nError: ${errDetail}` : body,
      type: "reminder",
      timestamp: new Date().toISOString(),
      status
    };

    onSendEmailLog(testLog);
    setIsSendingTest(false);
    setTestSentMessage(
      status === "sent"
        ? `✓ Test email sent via Gmail to ${recipientsStr}`
        : `Could not send test email: ${errDetail}`
    );
    setTimeout(() => setTestSentMessage(null), 5500);
  };

  const totalConfirmations = emailLogs.filter((l) => l.type === "confirmation").length;
  const totalReminders = emailLogs.filter((l) => l.type === "reminder").length;
  const totalReports = emailLogs.filter((l) => l.type === "report").length;

  const ongoingBookings = bookings.filter((b) => b.status === "Live Now");

  return (
    <div className="space-y-5 relative z-10">
      {/* HEADER & SUMMARY BAR */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-10 w-10 bg-teal-50 rounded-xl flex items-center justify-center border border-teal-200 shrink-0">
            <Mail className="h-5 w-5 text-teal-600" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">Timeline</h2>
              <span className="text-[11px] bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5 rounded-md font-semibold">
                Active
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Chronological log stream of band sessions, client contacts, payments, and alerts
            </p>
          </div>
        </div>

        {/* Action buttons: Clear All & Dispatch Test */}
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          {showClearConfirm ? (
            <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 p-1.5 rounded-xl animate-fadeIn">
              <span className="text-xs text-rose-800 font-semibold px-1.5">Clear all logs?</span>
              <button
                type="button"
                onClick={() => {
                  onClearAllLogs();
                  setShowClearConfirm(false);
                }}
                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                Clear All
              </button>
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              disabled={emailLogs.length === 0}
              className="cursor-pointer bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 px-3.5 py-2 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              title="Clear all logs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear All Logs</span>
            </button>
          )}

          {showTestConfirm ? (
            <div className="flex flex-wrap items-center gap-2 bg-teal-50 border border-teal-200 p-1.5 rounded-xl animate-fadeIn">
              <span className="text-xs text-teal-900 font-semibold px-1.5">
                Email all studio accounts via Gmail?
              </span>
              <button
                type="button"
                onClick={handleDispatchTestAlert}
                disabled={isSendingTest}
                className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                Send Now
              </button>
              <button
                type="button"
                onClick={() => setShowTestConfirm(false)}
                className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowTestConfirm(true)}
              disabled={isSendingTest}
              className="flex-1 sm:flex-none cursor-pointer bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              {isSendingTest ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  <span>Sending via Gmail...</span>
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  <span>Test Team Gmail Sync</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {testSentMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2.5 animate-fadeIn">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{testSentMessage}</span>
        </div>
      )}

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
                key={`timeline-live-${b.id}`}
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

                <LiveCountdown booking={b} onUpdateBookingStatus={onUpdateBookingStatus} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* METRIC CARDS STRIP */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">Total Logs</span>
          <div className="mt-1.5">
            <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
              {emailLogs.length}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">Logged events</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">Bookings Logged</span>
          <div className="mt-1.5">
            <span className="text-2xl font-extrabold text-teal-700 font-mono tabular-nums">
              {totalConfirmations}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">Session confirmations</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">Alerts</span>
          <div className="mt-1.5">
            <span className="text-2xl font-extrabold text-indigo-700 font-mono tabular-nums">
              {totalReminders}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">Soundcheck &amp; sync tests</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">Financial Reports</span>
          <div className="mt-1.5">
            <span className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums">
              {totalReports}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">Analytics statements</span>
          </div>
        </div>
      </div>

      {/* SEARCH & FILTER CONTROLS */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Search Input */}
          <div className="relative w-full md:w-96">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by band name, phone or details..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl text-xs sm:text-sm input-interactive focus:outline-none"
            />
          </div>

          {/* Type Filter Segmented Control — responsive 2x2 on mobile, 4-col on sm+ */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 w-full md:w-auto">
            {["All", "Confirmation", "Reminder", "Report"].map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  typeFilter === type
                    ? "bg-white text-teal-700 shadow-xs ring-1 ring-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {type === "All" ? "All Logs" : `${type}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 pt-2.5 border-t border-slate-200">
          <span>Active Timeline Stream</span>
          <span>
            Showing <strong className="text-slate-900 font-bold tabular-nums">{filteredLogs.length}</strong> log
            {filteredLogs.length !== 1 ? "s" : ""}
          </span>
        </div>
      </div>

      {/* TIMELINE STREAM */}
      <div className="space-y-3.5">
        {filteredLogs.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-sm">
            <AlertCircle className="h-9 w-9 text-slate-400 mx-auto mb-3" />
            <p className="text-sm text-slate-800 font-bold">No logs to display</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Whenever a session is confirmed in Bookings, it will appear here showing the band name, client mobile, amount paid, and timings.
            </p>
          </div>
        ) : (
          filteredLogs.map((log) => {
            const isExpanded = expandedLogId === log.id;
            const isCopied = copiedId === log.id;
            const clientName = getLogClientName(log) || "Studio Session";
            const phoneNumber = getLogPhoneNumber(log);
            const amountPaid = getLogAmountPaid(log);
            const timingFormatted =
              new Date(log.timestamp).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric"
              }) +
              " at " +
              new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

            const badgeStyles = {
              confirmation: "bg-teal-50 border-teal-200 text-teal-800",
              reminder: "bg-indigo-50 border-indigo-200 text-indigo-800",
              report: "bg-emerald-50 border-emerald-200 text-emerald-800"
            };

            return (
              <div
                key={log.id}
                className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-4 hover:border-slate-300 transition-colors"
              >
                {/* Header row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                      <Music className="h-5 w-5 text-teal-600" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                          {clientName}
                        </span>
                        <span
                          className={`text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-md border ${
                            badgeStyles[log.type] || "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        >
                          {log.type}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 font-mono block mt-0.5">
                        Logged on {timingFormatted}
                      </span>
                    </div>
                  </div>

                  {/* Copy & Inspect Actions */}
                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          log.id,
                          `Band: ${clientName}\nMobile: ${phoneNumber || "N/A"}\nPaid: ${
                            amountPaid || "N/A"
                          }\nTimings: ${log.hours ? `${log.hours}h • ` : ""}${timingFormatted}\nSubject: ${
                            log.subject
                          }\n\n${log.body}`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 transition-colors text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                      title="Copy log summary"
                    >
                      {isCopied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{isCopied ? "Copied" : "Copy"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 transition-colors text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{isExpanded ? "Less" : "Details"}</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* ESSENTIAL STATS ROW */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-200">
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                      <IndianRupee className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div>
                      <span className="text-[11px] font-medium text-slate-500 block">Amount Paid</span>
                      <span className="text-base font-bold font-mono text-emerald-700 tabular-nums">
                        {amountPaid || "Recorded"}
                      </span>
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                      <Clock className="h-4 w-4 text-teal-600" />
                    </div>
                    <div>
                      <span className="text-[11px] font-medium text-slate-500 block">Timings &amp; Duration</span>
                      <span className="text-xs font-bold font-mono text-slate-800">
                        {log.hours
                          ? `${log.hours} Hour${log.hours !== 1 ? "s" : ""} Session`
                          : timingFormatted}
                      </span>
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                      <Phone className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-medium text-slate-500 block">Client Mobile</span>
                      {phoneNumber ? (
                        <div className="flex items-center gap-2">
                          <a
                            href={`tel:${phoneNumber}`}
                            className="text-xs font-mono font-bold text-emerald-700 hover:text-emerald-800 hover:underline truncate"
                            title="Click to dial client"
                          >
                            {phoneNumber}
                          </a>
                          <a
                            href={`https://wa.me/${phoneNumber.replace(/[^\d]/g, "")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 rounded-md bg-emerald-100 hover:bg-emerald-200 text-emerald-700 shrink-0 transition-colors"
                            title="Open WhatsApp chat"
                          >
                            <MessageSquare className="h-3 w-3" />
                          </a>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Not on file</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Expandable log body */}
                {isExpanded && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs text-slate-700 text-left animate-fadeIn">
                    <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-700 leading-relaxed max-h-96 overflow-y-auto">
                      {log.body}
                    </pre>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

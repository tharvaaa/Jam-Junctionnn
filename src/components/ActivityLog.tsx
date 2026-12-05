/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo } from "react";
import { AuditAction, AuditLog } from "../types";
import { ALLOWED_ADMIN_EMAILS } from "../firebase";
import {
  ClipboardList,
  Search,
  Download,
  UserCheck,
  Filter,
  AlertCircle
} from "lucide-react";

interface ActivityLogProps {
  auditLogs: AuditLog[];
  currentUserEmail: string;
}

const ACTION_LABELS: Record<AuditAction, string> = {
  create: "Created",
  update: "Edited",
  status: "Status",
  delete: "Deleted",
  import: "Imported",
  clear: "Cleared",
  email: "Sent Email"
};

const ENTITY_LABELS: Record<AuditLog["entity"], string> = {
  booking: "Booking",
  timeline: "Timeline",
  note: "Studio Note",
  report: "Report"
};

function getActionTextTone(action: AuditAction): string {
  switch (action) {
    case "create":
    case "import":
      return "text-emerald-700 dark:text-emerald-400";
    case "update":
    case "status":
      return "text-teal-700 dark:text-teal-400";
    case "delete":
    case "clear":
      return "text-rose-700 dark:text-rose-400";
    case "email":
      return "text-indigo-700 dark:text-indigo-400";
  }
}

function formatAuditTimestamp(iso: string): { date: string; time: string } {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
      return { date: iso, time: "" };
    }
    return {
      date: d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      }),
      time: d.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      })
    };
  } catch {
    return { date: iso, time: "" };
  }
}

function getShortAccountName(email: string): string {
  const local = email.split("@")[0] || email;
  return local.length > 22 ? `${local.slice(0, 20)}…` : local;
}

export default function ActivityLog({ auditLogs, currentUserEmail }: ActivityLogProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAccount, setSelectedAccount] = useState<string>("all");
  const [selectedActionGroup, setSelectedActionGroup] = useState<string>("All");

  // Combine authorized admin emails with any additional actor emails present in logs
  const knownAccounts = useMemo(() => {
    const set = new Set<string>(ALLOWED_ADMIN_EMAILS.map((e) => e.toLowerCase()));
    auditLogs.forEach((log) => {
      if (log.actorEmail) set.add(log.actorEmail.trim().toLowerCase());
    });
    return Array.from(set);
  }, [auditLogs]);

  // Count total actions per account
  const accountCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    knownAccounts.forEach((acc) => {
      counts[acc] = 0;
    });
    auditLogs.forEach((log) => {
      const key = (log.actorEmail || "").trim().toLowerCase();
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [auditLogs, knownAccounts]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const actorKey = (log.actorEmail || "").trim().toLowerCase();
      const matchesAccount = selectedAccount === "all" || actorKey === selectedAccount;

      let matchesAction = true;
      if (selectedActionGroup === "Created") {
        matchesAction = log.action === "create" || log.action === "import";
      } else if (selectedActionGroup === "Edited") {
        matchesAction = log.action === "update" || log.action === "status";
      } else if (selectedActionGroup === "Deleted") {
        matchesAction = log.action === "delete" || log.action === "clear";
      } else if (selectedActionGroup === "Emails") {
        matchesAction = log.action === "email";
      }

      const matchesSearch =
        !q ||
        actorKey.includes(q) ||
        (log.actorName || "").toLowerCase().includes(q) ||
        log.targetName.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        (log.changes || []).some((c) => c.toLowerCase().includes(q));

      return matchesAccount && matchesAction && matchesSearch;
    });
  }, [auditLogs, searchQuery, selectedAccount, selectedActionGroup]);

  const handleExportCsv = () => {
    const headers = [
      "Timestamp",
      "Account Email",
      "Account Name",
      "Action",
      "Section",
      "Target",
      "Summary",
      "Field Changes"
    ];
    const rows = filteredLogs.map((log) => [
      `"${log.timestamp}"`,
      `"${(log.actorEmail || "").replace(/"/g, '""')}"`,
      `"${(log.actorName || "").replace(/"/g, '""')}"`,
      ACTION_LABELS[log.action] || log.action,
      ENTITY_LABELS[log.entity] || log.entity,
      `"${(log.targetName || "").replace(/"/g, '""')}"`,
      `"${(log.summary || "").replace(/"/g, '""')}"`,
      `"${(log.changes || []).join(" | ").replace(/"/g, '""')}"`
    ]);

    const csv = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `JAM_JUNCTION_Activity_Audit_Log_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 relative z-10">
      {/* HEADER BAR */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-colors">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="h-10 w-10 bg-teal-50 dark:bg-teal-950/70 rounded-xl flex items-center justify-center border border-teal-200 dark:border-teal-800 shrink-0">
            <ClipboardList className="h-5 w-5 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Account Activity Log
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Separate audit trail recording every booking, price, status, note, and report change by account
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredLogs.length === 0}
          className="cursor-pointer bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-3.5 py-2 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
          <span>Export Audit CSV</span>
        </button>
      </div>

      {/* PER-ACCOUNT SUMMARY STRIP (CLICKABLE TO FILTER BY ACCOUNT) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {knownAccounts.slice(0, 4).map((acc) => {
          const isSelected = selectedAccount === acc;
          const isCurrent = acc === currentUserEmail.trim().toLowerCase();
          const count = accountCounts[acc] || 0;

          return (
            <button
              key={acc}
              type="button"
              onClick={() => setSelectedAccount(isSelected ? "all" : acc)}
              className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer ${
                isSelected
                  ? "bg-teal-50/70 dark:bg-teal-950/40 border-teal-400 dark:border-teal-600 shadow-xs"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-sm"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span className="truncate">{getShortAccountName(acc)}</span>
                </span>
                {isCurrent && (
                  <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400 shrink-0">
                    You
                  </span>
                )}
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-1" title={acc}>
                {acc}
              </p>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white tabular-nums">
                  {count}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {count === 1 ? "change logged" : "changes logged"}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* SEARCH & FILTER BAR */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-4 relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search account, band, or change..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl text-xs sm:text-sm input-interactive focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              aria-label="Filter by account"
              value={selectedAccount}
              onChange={(e) => setSelectedAccount(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-teal-600 cursor-pointer"
            >
              <option value="all">All Accounts ({auditLogs.length})</option>
              {knownAccounts.map((acc) => (
                <option key={acc} value={acc}>
                  {acc} ({accountCounts[acc] || 0})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-5 grid grid-cols-5 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            {["All", "Created", "Edited", "Deleted", "Emails"].map((group) => (
              <button
                key={group}
                type="button"
                onClick={() => setSelectedActionGroup(group)}
                className={`text-xs font-semibold py-1.5 px-1 rounded-lg transition-colors cursor-pointer truncate ${
                  selectedActionGroup === group
                    ? "bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs ring-1 ring-slate-200 dark:ring-slate-700"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {group}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pt-2.5 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>
              Showing <strong className="text-slate-900 dark:text-white font-bold tabular-nums">{filteredLogs.length}</strong>{" "}
              of <span className="font-mono tabular-nums">{auditLogs.length}</span> recorded change
              {auditLogs.length !== 1 ? "s" : ""}
            </span>
          </div>

          {(selectedAccount !== "all" || selectedActionGroup !== "All" || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setSelectedAccount("all");
                setSelectedActionGroup("All");
                setSearchQuery("");
              }}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* AUDIT TRAIL TABLE / STREAM */}
      {filteredLogs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center shadow-sm">
          <AlertCircle className="h-9 w-9 text-slate-400 dark:text-slate-500 mx-auto mb-3" />
          <p className="text-sm text-slate-800 dark:text-slate-100 font-bold">
            {auditLogs.length === 0 ? "No account changes recorded yet" : "No changes match your current filter"}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            {auditLogs.length === 0
              ? "Every booking created, edited, imported, deleted, status change, note update, or report emailed will automatically appear here with the exact account email and timestamp."
              : "Try clearing the search box or switching back to All Accounts."}
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                  <th className="py-3 px-4 w-44">When</th>
                  <th className="py-3 px-4 w-56">Account</th>
                  <th className="py-3 px-4 w-36">Action</th>
                  <th className="py-3 px-4">Target &amp; Changes Made</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredLogs.map((log) => {
                  const { date, time } = formatAuditTimestamp(log.timestamp);
                  const isYou =
                    (log.actorEmail || "").trim().toLowerCase() === currentUserEmail.trim().toLowerCase();

                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors align-top"
                    >
                      <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                        <span className="text-slate-900 dark:text-slate-100 font-semibold block">{date}</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">{time}</span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-mono text-slate-900 dark:text-slate-100 font-semibold break-all">
                          {log.actorEmail}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {log.actorName ? log.actorName : "Studio Admin"}
                          {isYou ? " · Current session" : ""}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`font-bold block ${getActionTextTone(log.action)}`}>
                          {ACTION_LABELS[log.action]}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                          {ENTITY_LABELS[log.entity]}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 space-y-1">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {log.targetName}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {log.summary}
                        </p>
                        {log.changes && log.changes.length > 0 && (
                          <div className="pt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {log.changes.map((diff, idx) => (
                              <span key={idx}>
                                {idx > 0 && <span className="mr-3 text-slate-300 dark:text-slate-700">&middot;</span>}
                                {diff}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked List */}
          <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
            {filteredLogs.map((log) => {
              const { date, time } = formatAuditTimestamp(log.timestamp);
              return (
                <div key={`mob-${log.id}`} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-bold ${getActionTextTone(log.action)}`}>
                      {ACTION_LABELS[log.action]} · {ENTITY_LABELS[log.entity]}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {date} {time}
                    </span>
                  </div>

                  <div className="text-sm font-bold text-slate-900 dark:text-white">{log.targetName}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{log.summary}</p>

                  {log.changes && log.changes.length > 0 && (
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5 tabular-nums pt-0.5">
                      {log.changes.map((diff, idx) => (
                        <div key={idx}>{diff}</div>
                      ))}
                    </div>
                  )}

                  <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    By {log.actorEmail}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

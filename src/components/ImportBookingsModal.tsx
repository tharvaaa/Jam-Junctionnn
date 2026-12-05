/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, ChangeEvent } from "react";
import { BookingStatus, BookingType } from "../types";
import {
  ImportBookingDraft,
  extractBookingsFromRawText,
  fetchRecoveredBookingsAsset,
  getDefaultRateForType,
  getLocalTodayISO,
  sortDraftsChronologically
} from "../services/bookingImportParser";
import { ALLOWED_ADMIN_EMAILS } from "../firebase";
import {
  X,
  Upload,
  FileText,
  Check,
  Calendar,
  Trash2,
  Plus,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  FolderOpen
} from "lucide-react";

export interface BulkImportProgress {
  completed: number;
  total: number;
  currentClient: string;
}

export interface BulkImportResult {
  savedBookings: number;
  savedTimelineLogs: number;
  calendarEventsCreated: number;
  calendarSkippedOrFailed: string[];
}

interface ImportBookingsModalProps {
  onClose: () => void;
  onImportBookings: (
    drafts: ImportBookingDraft[],
    options: {
      createCalendarForUpcoming: boolean;
      sourceLabel?: string;
    },
    onProgress: (progress: BulkImportProgress) => void
  ) => Promise<BulkImportResult>;
  onNavigateTab?: (tab: "entry" | "schedule" | "timeline" | "revenue" | "notes") => void;
  hasWorkspaceToken?: boolean;
}

type ModalStep = "input" | "review" | "importing" | "done";

export default function ImportBookingsModal({
  onClose,
  onImportBookings,
  onNavigateTab,
  hasWorkspaceToken = false
}: ImportBookingsModalProps) {
  const todayISO = getLocalTodayISO();
  const currentYear = new Date().getFullYear();

  const [step, setStep] = useState<ModalStep>("input");
  const [rawText, setRawText] = useState("");
  const [defaultYear, setDefaultYear] = useState<number>(currentYear);
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractMethod, setExtractMethod] = useState<"structured-log" | "csv" | "gemini-ai" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Step 2 review state
  const [drafts, setDrafts] = useState<ImportBookingDraft[]>([]);
  const [createCalendarForUpcoming, setCreateCalendarForUpcoming] = useState(true);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);

  // Step 3 progress & result
  const [progress, setProgress] = useState<BulkImportProgress>({
    completed: 0,
    total: 0,
    currentClient: ""
  });
  const [result, setResult] = useState<BulkImportResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const upcomingEligibleCount = drafts.filter(
    (d) => d.date >= todayISO && d.status !== "Cancelled" && d.status !== "Completed"
  ).length;
  const pastCount = drafts.filter((d) => d.date < todayISO || d.status === "Completed").length;
  const totalRevenue = drafts.reduce((sum, d) => (d.status !== "Cancelled" ? sum + d.totalAmount : sum), 0);
  const totalAdvance = drafts.reduce((sum, d) => (d.status !== "Cancelled" ? sum + d.advancePaid : sum), 0);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      setRawText(text);
      setUploadedFileName(file.name);
    } catch {
      setErrorMsg("Could not read the selected file. Please try a .txt or .csv file.");
    } finally {
      e.target.value = "";
    }
  };

  const handleLoadAttachedRecoveryFile = async () => {
    setErrorMsg(null);
    try {
      const text = await fetchRecoveredBookingsAsset();
      setRawText(text);
      setUploadedFileName("data_cfd594d6.txt");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load the recovery file.");
    }
  };

  const handleExtract = async (forceAI = false) => {
    if (!rawText.trim() || isExtracting) return;
    setIsExtracting(true);
    setErrorMsg(null);
    try {
      const parsed = await extractBookingsFromRawText(rawText, {
        defaultYear,
        todayISO,
        forceAI
      });
      setDrafts(parsed.drafts);
      setExtractMethod(parsed.method);
      // If every parsed row already had "Google Calendar Event: Added", default calendar checkbox off to prevent duplicate invites unless checked
      const allAlreadyInCalendar =
        parsed.drafts.length > 0 && parsed.drafts.every((d) => d.calendarAlreadyAdded);
      setCreateCalendarForUpcoming(!allAlreadyInCalendar);
      setStep("review");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not extract bookings from the provided text.");
    } finally {
      setIsExtracting(false);
    }
  };

  const handleUpdateRow = (tempId: string, patch: Partial<ImportBookingDraft>) => {
    setDrafts((prev) =>
      prev.map((row) => {
        if (row.tempId !== tempId) return row;
        const next: ImportBookingDraft = { ...row, ...patch };
        if (patch.type !== undefined && patch.finalRate === undefined) {
          next.finalRate = getDefaultRateForType(patch.type);
          next.totalAmount = Math.round(next.finalRate * next.hours);
        } else if (patch.hours !== undefined || patch.finalRate !== undefined) {
          if (patch.totalAmount === undefined) {
            next.totalAmount = Math.round(next.finalRate * next.hours);
          }
        }
        return next;
      })
    );
  };

  const handleRemoveRow = (tempId: string) => {
    setDrafts((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  const handleAddBlankRow = () => {
    const newRow: ImportBookingDraft = {
      tempId: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      clientName: "",
      phoneNumber: "",
      date: todayISO,
      timeSlot: "4:00 PM - 6:00 PM",
      type: "Jam",
      hours: 2,
      finalRate: 350,
      totalAmount: 700,
      advancePaid: 0,
      status: "Up Next",
      customRequests: ""
    };
    setDrafts((prev) => [...prev, newRow]);
  };

  const handleExecuteImport = async () => {
    const validDrafts = sortDraftsChronologically(
      drafts.filter((d) => d.clientName.trim().length > 0 && d.date.trim().length > 0)
    );
    if (validDrafts.length === 0) {
      setErrorMsg("Please keep at least one booking with a client name and date.");
      setShowConfirmDialog(false);
      return;
    }

    setShowConfirmDialog(false);
    setStep("importing");
    setErrorMsg(null);
    setProgress({ completed: 0, total: validDrafts.length, currentClient: validDrafts[0].clientName });

    try {
      const res = await onImportBookings(
        validDrafts,
        {
          createCalendarForUpcoming,
          sourceLabel: uploadedFileName || "Imported Text"
        },
        (p) => setProgress(p)
      );
      setResult(res);
      setStep("done");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save imported bookings to Firestore.");
      setStep("review");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/50 dark:bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-left">
        {/* MODAL HEADER */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate">
              Import Recovered Bookings
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Paste WhatsApp messages, notes, or booking logs to sync directly into Cloud Firestore
            </p>
          </div>

          <button
            type="button"
            disabled={step === "importing"}
            onClick={onClose}
            aria-label="Close import dialog"
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors disabled:opacity-40 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* STEP BREADCRUMB BAR (UNBOXED CLEAN TYPOGRAPHY) */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 text-xs font-medium shrink-0 overflow-x-auto">
          <span
            className={
              step === "input"
                ? "text-teal-700 dark:text-teal-400 font-bold whitespace-nowrap"
                : "text-slate-500 dark:text-slate-400 whitespace-nowrap"
            }
          >
            1. Paste or Upload
          </span>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span
            className={
              step === "review"
                ? "text-teal-700 dark:text-teal-400 font-bold whitespace-nowrap"
                : "text-slate-500 dark:text-slate-400 whitespace-nowrap"
            }
          >
            2. Review &amp; Confirm
          </span>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span
            className={
              step === "importing" || step === "done"
                ? "text-teal-700 dark:text-teal-400 font-bold whitespace-nowrap"
                : "text-slate-500 dark:text-slate-400 whitespace-nowrap"
            }
          >
            3. Cloud Sync
          </span>
        </div>

        {/* BODY CONTENT */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-medium flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* STEP 1: INPUT RAW TEXT OR UPLOAD FILE */}
          {step === "input" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.csv,text/plain,text/csv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Upload .txt / .csv File</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLoadAttachedRecoveryFile}
                    className="px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Load Uploaded Log (6 bookings)</span>
                  </button>

                  {uploadedFileName && (
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                      <span>{uploadedFileName}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <label htmlFor="import-default-year" className="text-slate-600 dark:text-slate-300 font-medium">
                    Default Year
                  </label>
                  <select
                    id="import-default-year"
                    value={defaultYear}
                    onChange={(e) => setDefaultYear(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-xs focus:outline-none focus:border-teal-600"
                  >
                    {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Paste WhatsApp chats, plain-text notes, or JAM JUNCTION confirmation logs
                </label>
                <textarea
                  rows={11}
                  value={rawText}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={
                    "Example WhatsApp or plain-text notes:\n" +
                    "1) 6 Dec 4pm-9pm Pravin Jam 5 hrs ₹1750\n" +
                    "2) Aalap Bhat 7049733101 - 7 Dec 1pm to 7pm Jam adv 500\n\n" +
                    "Or paste copied Timeline / Gmail confirmation messages directly."
                  }
                  className="w-full p-3.5 rounded-xl text-xs sm:text-sm font-mono input-interactive focus:outline-none leading-relaxed resize-y"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  JAM JUNCTION logs &amp; CSVs parse instantly · Freeform WhatsApp chats use smart AI extraction.
                </span>
                <span className="font-mono tabular-nums">{rawText.length.toLocaleString()} chars</span>
              </div>
            </div>
          )}

          {/* STEP 2: REVIEW & INLINE EDIT TABLE */}
          {step === "review" && (
            <div className="space-y-4">
              {/* Clean unboxed summary strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  <span>
                    <strong className="text-slate-900 dark:text-white">{drafts.length}</strong> sessions
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">&middot;</span>
                  <span>
                    <strong className="text-teal-700 dark:text-teal-400">{upcomingEligibleCount}</strong> upcoming
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">&middot;</span>
                  <span>
                    <strong className="text-slate-800 dark:text-slate-200">{pastCount}</strong> past/completed
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">&middot;</span>
                  <span>
                    Total <strong className="text-slate-900 dark:text-white">₹{totalRevenue.toLocaleString()}</strong>
                  </span>
                  {totalAdvance > 0 && (
                    <>
                      <span className="text-slate-300 dark:text-slate-700">&middot;</span>
                      <span>
                        Advance <strong className="text-emerald-700 dark:text-emerald-400">₹{totalAdvance.toLocaleString()}</strong>
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {extractMethod && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Parsed via{" "}
                      {extractMethod === "structured-log"
                        ? "Studio Log Format"
                        : extractMethod === "csv"
                        ? "CSV Columns"
                        : "AI Extractor"}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleAddBlankRow}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Row</span>
                  </button>
                </div>
              </div>

              {/* Editable Bookings Grid */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Time Slot</th>
                      <th className="py-2.5 px-3">Client / Band</th>
                      <th className="py-2.5 px-3">Phone</th>
                      <th className="py-2.5 px-3">Mode</th>
                      <th className="py-2.5 px-2.5 text-right">Hrs</th>
                      <th className="py-2.5 px-2.5 text-right">Rate</th>
                      <th className="py-2.5 px-2.5 text-right">Total</th>
                      <th className="py-2.5 px-2.5 text-right">Advance</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-2 w-9"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {drafts.map((row) => (
                      <tr
                        key={row.tempId}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="p-2">
                          <input
                            type="date"
                            value={row.date}
                            onChange={(e) => handleUpdateRow(row.tempId, { date: e.target.value })}
                            className="w-[126px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-xs tabular-nums focus:outline-none focus:border-teal-600"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.timeSlot}
                            onChange={(e) => handleUpdateRow(row.tempId, { timeSlot: e.target.value })}
                            className="w-[144px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-xs tabular-nums focus:outline-none focus:border-teal-600"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.clientName}
                            placeholder="Band name"
                            onChange={(e) => handleUpdateRow(row.tempId, { clientName: e.target.value })}
                            className="w-full min-w-[130px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold text-xs focus:outline-none focus:border-teal-600"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.phoneNumber}
                            placeholder="Optional"
                            onChange={(e) => handleUpdateRow(row.tempId, { phoneNumber: e.target.value })}
                            className="w-[122px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-mono text-xs focus:outline-none focus:border-teal-600"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={row.type}
                            onChange={(e) => handleUpdateRow(row.tempId, { type: e.target.value as BookingType })}
                            className="px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:border-teal-600"
                          >
                            <option value="Jam">Jam</option>
                            <option value="Karaoke">Karaoke</option>
                            <option value="Recording">Recording</option>
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={0.25}
                            max={24}
                            step={0.5}
                            value={row.hours}
                            onChange={(e) =>
                              handleUpdateRow(row.tempId, {
                                hours: Math.max(0.25, Math.min(24, parseFloat(e.target.value) || 1))
                              })
                            }
                            className="w-[56px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-xs text-right tabular-nums focus:outline-none focus:border-teal-600"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={0}
                            step={25}
                            value={row.finalRate}
                            onChange={(e) =>
                              handleUpdateRow(row.tempId, {
                                finalRate: Math.max(0, parseInt(e.target.value, 10) || 0)
                              })
                            }
                            className="w-[68px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-xs text-right tabular-nums focus:outline-none focus:border-teal-600"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={0}
                            step={50}
                            value={row.totalAmount}
                            onChange={(e) =>
                              handleUpdateRow(row.tempId, {
                                totalAmount: Math.max(0, parseInt(e.target.value, 10) || 0)
                              })
                            }
                            className="w-[78px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono font-bold text-xs text-right tabular-nums focus:outline-none focus:border-teal-600"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={0}
                            step={50}
                            value={row.advancePaid}
                            onChange={(e) =>
                              handleUpdateRow(row.tempId, {
                                advancePaid: Math.max(0, parseInt(e.target.value, 10) || 0)
                              })
                            }
                            className="w-[72px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 font-mono font-semibold text-xs text-right tabular-nums focus:outline-none focus:border-teal-600"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={row.status}
                            onChange={(e) => handleUpdateRow(row.tempId, { status: e.target.value as BookingStatus })}
                            className="px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-teal-600"
                          >
                            <option value="Up Next">Up Next</option>
                            <option value="Live Now">Live Now</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.tempId)}
                            aria-label={`Remove ${row.clientName}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Google Calendar option for upcoming dates */}
              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-teal-300 dark:hover:border-teal-700 transition-colors text-xs">
                <input
                  type="checkbox"
                  checked={createCalendarForUpcoming}
                  onChange={(e) => setCreateCalendarForUpcoming(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer accent-teal-600"
                />
                <div className="flex-1">
                  <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    <span>
                      Also create Google Calendar events for upcoming dates ({upcomingEligibleCount} session
                      {upcomingEligibleCount !== 1 ? "s" : ""})
                    </span>
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                    Invites {ALLOWED_ADMIN_EMAILS.join(", ")}. No past Gmail emails are sent during recovery import.
                    {drafts.some((d) => d.calendarAlreadyAdded) &&
                      " Note: these logs already show Calendar Event Added — leave unchecked if they are already on your calendar."}
                  </span>
                </div>
              </label>

              {!hasWorkspaceToken && createCalendarForUpcoming && upcomingEligibleCount > 0 && (
                <p className="text-[11px] text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                  Google Calendar is not connected in this session yet — confirming will prompt Google Calendar permission before creating events.
                </p>
              )}
            </div>
          )}

          {/* STEP 3: IMPORTING PROGRESS */}
          {step === "importing" && (
            <div className="py-10 flex flex-col items-center justify-center text-center space-y-4">
              <RefreshCw className="h-8 w-8 text-teal-600 dark:text-teal-400 animate-spin" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Syncing bookings to Cloud Firestore...
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {progress.completed} of {progress.total} completed
                  {progress.currentClient ? ` · ${progress.currentClient}` : ""}
                </p>
              </div>
              <div className="w-full max-w-md h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-600 dark:bg-teal-400 transition-all duration-200"
                  style={{
                    width: `${progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 10}%`
                  }}
                />
              </div>
            </div>
          )}

          {/* STEP 4: COMPLETION SUMMARY */}
          {step === "done" && result && (
            <div className="py-6 space-y-5">
              <div className="flex items-start gap-3.5 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                <div className="h-9 w-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/70 flex items-center justify-center shrink-0">
                  <Check className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
                </div>
                <div className="space-y-1 text-xs">
                  <h4 className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
                    Recovery Import Complete
                  </h4>
                  <p className="text-emerald-800 dark:text-emerald-200 leading-relaxed font-mono tabular-nums">
                    Saved <strong>{result.savedBookings}</strong> booking{result.savedBookings !== 1 ? "s" : ""} to Cloud
                    Firestore · Logged <strong>{result.savedTimelineLogs}</strong> Timeline record
                    {result.savedTimelineLogs !== 1 ? "s" : ""} · Created{" "}
                    <strong>{result.calendarEventsCreated}</strong> Google Calendar event
                    {result.calendarEventsCreated !== 1 ? "s" : ""}.
                  </p>
                  <p className="text-emerald-700 dark:text-emerald-300">
                    All sessions are now automatically arranged in Live Schedule, Today&apos;s Schedule, Timeline, and
                    Weekly / Monthly Revenue Analytics.
                  </p>
                </div>
              </div>

              {result.calendarSkippedOrFailed.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <p className="font-semibold">Google Calendar Sync Notes:</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                    {result.calendarSkippedOrFailed.slice(0, 5).map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                {onNavigateTab && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateTab("schedule");
                        onClose();
                      }}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Open Live Schedule
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateTab("revenue");
                        onClose();
                      }}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Open Revenue Analytics
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        {/* EXPLICIT CONFIRMATION OVERLAY BEFORE FIRESTORE & GOOGLE CALENDAR MUTATIONS */}
        {showConfirmDialog && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">Confirm Bulk Import</h4>
                <button
                  type="button"
                  onClick={() => setShowConfirmDialog(false)}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <p>Review what will be written before proceeding:</p>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2 font-mono tabular-nums">
                  <div className="flex justify-between gap-2">
                    <span className="font-sans text-slate-500 dark:text-slate-400">Firestore Bookings</span>
                    <span className="font-bold text-slate-900 dark:text-white">{drafts.length} rows (all imported)</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-sans text-slate-500 dark:text-slate-400">Timeline Logs</span>
                    <span className="font-bold text-slate-900 dark:text-white">{drafts.length} records (no emails)</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-sans text-slate-500 dark:text-slate-400">Google Calendar Events</span>
                    <span className="font-bold text-teal-700 dark:text-teal-400">
                      {createCalendarForUpcoming ? `${upcomingEligibleCount} upcoming` : "0 (skipped)"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <span className="font-sans text-slate-600 dark:text-slate-300 font-semibold">Total Value</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">₹{totalRevenue.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowConfirmDialog(false)}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteImport}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Confirm &amp; Import</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL FOOTER FOR STEPS 1 & 2 */}
        {(step === "input" || step === "review") && (
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            {step === "input" ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!rawText.trim() || isExtracting}
                    onClick={() => handleExtract(true)}
                    className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 whitespace-nowrap"
                  >
                    Force AI Parse
                  </button>
                  <button
                    type="button"
                    disabled={!rawText.trim() || isExtracting}
                    onClick={() => handleExtract(false)}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 shadow-sm whitespace-nowrap"
                  >
                    {isExtracting ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>Extracting...</span>
                      </>
                    ) : (
                      <>
                        <span>Extract Bookings</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setStep("input")}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Back to Text
                </button>

                <button
                  type="button"
                  disabled={drafts.length === 0}
                  onClick={() => setShowConfirmDialog(true)}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 shadow-sm whitespace-nowrap"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Import {drafts.length} Booking{drafts.length !== 1 ? "s" : ""}</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

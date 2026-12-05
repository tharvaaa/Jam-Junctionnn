/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from "xlsx";
import { BookingStatus, BookingType } from "../types";

export interface ImportBookingDraft {
  tempId: string;
  clientName: string;
  phoneNumber: string;
  date: string; // YYYY-MM-DD
  timeSlot: string; // e.g. "4:00 PM - 9:00 PM"
  type: BookingType;
  hours: number;
  finalRate: number;
  totalAmount: number;
  advancePaid: number;
  status: BookingStatus;
  customRequests: string;
  originalSubject?: string;
  originalBody?: string;
  calendarAlreadyAdded?: boolean;
}

export interface ParseResult {
  drafts: ImportBookingDraft[];
  method: "excel" | "structured-log" | "csv" | "gemini-ai";
  skippedNonSessionCount?: number;
}

export interface ExcelWorkbookPreview {
  fileName: string;
  sheetNames: string[];
  selectedSheet: string;
  sheets: Record<string, unknown[][]>;
  rowCounts: Record<string, number>;
}

export function getLocalTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function getDefaultRateForType(type: BookingType): number {
  if (type === "Karaoke") return 400;
  if (type === "Recording") return 600;
  return 350;
}

/**
 * Strictly matches ONLY the 3 supported studio session types: Jam, Karaoke, Recording.
 * Returns null for any other non-empty value so non-session rows (expenses, rentals, etc.) are excluded.
 */
export function matchStrictBookingType(raw?: unknown): BookingType | null {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return null;
  if (s.includes("karaoke")) return "Karaoke";
  if (s.includes("record")) return "Recording";
  if (s.includes("jam") || s.includes("rehearsal")) return "Jam";
  return null;
}

export function normalizeBookingType(raw?: unknown): BookingType {
  return matchStrictBookingType(raw) || "Jam";
}

export function normalizePhoneNumber(raw?: unknown): string {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const numStr = String(Math.round(raw));
    return numStr.length >= 7 ? numStr.slice(0, 30) : "";
  }
  const s = String(raw || "").trim();
  if (!s) return "";
  const lower = s.toLowerCase();
  if (lower === "n/a" || lower === "na" || lower === "none" || lower === "not provided" || lower === "-") {
    return "";
  }
  return s.slice(0, 30);
}

export function parseCurrencyNumber(raw?: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const str = String(raw || "").replace(/[₹$,\s]/g, "");
  const match = str.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const val = parseFloat(match[1]);
  return Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
}

export function parseHoursNumber(raw?: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.max(0.25, Math.min(24, Math.round(raw * 100) / 100));
  }
  const str = String(raw || "").trim();
  if (!str) return 0;
  // Support "1h 30m" / "2 hrs 30 mins"
  const hmMatch = str.match(/(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\s*(\d+)\s*m/i);
  if (hmMatch) {
    const hrs = parseFloat(hmMatch[1]) + parseInt(hmMatch[2], 10) / 60;
    return Math.max(0.25, Math.min(24, Math.round(hrs * 100) / 100));
  }
  // Support "90 mins"
  const minsOnlyMatch = str.match(/^(\d+)\s*m(?:ins?|inutes?)?$/i);
  if (minsOnlyMatch) {
    const hrs = parseInt(minsOnlyMatch[1], 10) / 60;
    return Math.max(0.25, Math.min(24, Math.round(hrs * 100) / 100));
  }
  const match = str.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const val = parseFloat(match[1]);
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.max(0.25, Math.min(24, Math.round(val * 100) / 100));
}

function parseSingleTimeToMinutes(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0 && raw < 1) {
    return Math.round(raw * 1440) % 1440;
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.getHours() * 60 + raw.getMinutes();
  }
  const cleaned = String(raw || "").trim().replace(/\./g, ":");
  if (!cleaned) return null;

  const match12 = cleaned.match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(AM|PM)$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = parseInt(match12[2] || "0", 10);
    const period = match12[3].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (period === "AM") h = h === 12 ? 0 : h;
    else h = h === 12 ? 12 : h + 12;
    return h * 60 + m;
  }
  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    const h = parseInt(match24[1], 10);
    const m = parseInt(match24[2], 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }
  return null;
}

export function formatMinutesTo12Hour(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export function normalizeTimeSlot(raw?: unknown, fallbackHours = 2): { timeSlot: string; derivedHours: number | null } {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0 && raw < 1) {
    const startM = Math.round(raw * 1440) % 1440;
    const endM = startM + Math.round(Math.max(0.5, fallbackHours) * 60);
    return {
      timeSlot: `${formatMinutesTo12Hour(startM)} - ${formatMinutesTo12Hour(endM)}`,
      derivedHours: null
    };
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const startM = raw.getHours() * 60 + raw.getMinutes();
    const endM = startM + Math.round(Math.max(0.5, fallbackHours) * 60);
    return {
      timeSlot: `${formatMinutesTo12Hour(startM)} - ${formatMinutesTo12Hour(endM)}`,
      derivedHours: null
    };
  }

  const s = String(raw || "").trim();
  if (!s) {
    return { timeSlot: "2:00 PM - 4:00 PM", derivedHours: null };
  }
  const parts = s.split(/\s*(?:-|–|—|\bto\b)\s*/i).filter(Boolean);
  if (parts.length >= 2) {
    const startM = parseSingleTimeToMinutes(parts[0]);
    const endM = parseSingleTimeToMinutes(parts[1]);
    if (startM !== null && endM !== null) {
      let diff = endM - startM;
      if (diff <= 0) diff += 1440;
      const derivedHours = Math.max(0.25, Math.min(24, Math.round((diff / 60) * 100) / 100));
      return {
        timeSlot: `${formatMinutesTo12Hour(startM)} - ${formatMinutesTo12Hour(endM)}`,
        derivedHours
      };
    }
  }
  if (parts.length === 1) {
    const startM = parseSingleTimeToMinutes(parts[0]);
    if (startM !== null) {
      const endM = startM + Math.round(Math.max(0.5, fallbackHours) * 60);
      return {
        timeSlot: `${formatMinutesTo12Hour(startM)} - ${formatMinutesTo12Hour(endM)}`,
        derivedHours: null
      };
    }
  }
  return { timeSlot: s.slice(0, 60), derivedHours: null };
}

function tryParseDateISO(raw: unknown, defaultYear = new Date().getFullYear()): string | null {
  if (raw === null || raw === undefined || raw === "") return null;

  // Handle native JS Date returned by SheetJS cellDates: true
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    // SheetJS stores spreadsheet dates near midnight UTC or local; add a small buffer to avoid DST/offset drift
    const adjusted = new Date(raw.getTime() + 12 * 60 * 60 * 1000);
    const yyyy = adjusted.getUTCFullYear();
    const mm = String(adjusted.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(adjusted.getUTCDate()).padStart(2, "0");
    if (yyyy >= 2000 && yyyy <= 2100) {
      return `${yyyy}-${mm}-${dd}`;
    }
  }

  // Handle Excel numeric date serial (e.g. 45992)
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 36526 && raw <= 73050) {
    const parsedCode = XLSX.SSF.parse_date_code(raw);
    if (parsedCode && parsedCode.y >= 2000 && parsedCode.y <= 2100) {
      return `${parsedCode.y}-${String(parsedCode.m).padStart(2, "0")}-${String(parsedCode.d).padStart(2, "0")}`;
    }
  }

  const s = String(raw).trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YY (Indian studio date convention)
  const dmyMatch = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (dmyMatch) {
    let first = parseInt(dmyMatch[1], 10);
    let second = parseInt(dmyMatch[2], 10);
    let yStr = dmyMatch[3];
    if (yStr.length === 2) yStr = `20${yStr}`;
    // If second > 12 and first <= 12, it's MM/DD/YYYY
    let d = first;
    let m = second;
    if (second > 12 && first <= 12) {
      m = first;
      d = second;
    }
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${yStr}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  // Month name formats: "15 Nov 2025", "15-Nov-25", "Nov 15", "15th November"
  const cleanedOrdinal = s.replace(/(\d{1,2})(?:st|nd|rd|th)\b/gi, "$1");
  const hasMonthWord = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/i.test(cleanedOrdinal);
  if (hasMonthWord) {
    const withYear = /\b\d{4}\b/.test(cleanedOrdinal)
      ? cleanedOrdinal
      : cleanedOrdinal.replace(/(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*)[-\s]+(\d{2})$/i, "$1 20$2");
    const parseInput = /\b\d{4}\b/.test(withYear) ? withYear : `${withYear} ${defaultYear}`;
    const parsed = new Date(parseInput);
    if (!Number.isNaN(parsed.getTime())) {
      const yyyy = /\b\d{4}\b/.test(withYear) ? parsed.getFullYear() : defaultYear;
      const mm = String(parsed.getMonth() + 1).padStart(2, "0");
      const dd = String(parsed.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
  }

  return null;
}

export function normalizeDateISO(raw?: unknown, defaultYear = new Date().getFullYear()): string {
  return tryParseDateISO(raw, defaultYear) || getLocalTodayISO();
}

export function inferBookingStatus(rawStatus: unknown, dateISO: string, todayISO = getLocalTodayISO()): BookingStatus {
  const s = String(rawStatus || "").toLowerCase().trim();
  if (s.includes("cancel")) return "Cancelled";
  if (s.includes("live")) return "Live Now";
  if (s.includes("complet") || s.includes("done") || s.includes("settled") || s.includes("paid")) return "Completed";
  if (s.includes("up next") || s.includes("upcoming") || s.includes("confirm")) {
    return dateISO < todayISO ? "Completed" : "Up Next";
  }
  return dateISO < todayISO ? "Completed" : "Up Next";
}

export function getStartTimeSortKey(timeSlot: string): number {
  const firstPart = (timeSlot || "").split(/\s*[-–—]\s*/)[0] || "";
  const mins = parseSingleTimeToMinutes(firstPart);
  return mins === null ? 0 : mins;
}

export function sortDraftsChronologically(drafts: ImportBookingDraft[]): ImportBookingDraft[] {
  return [...drafts].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    return getStartTimeSortKey(a.timeSlot) - getStartTimeSortKey(b.timeSlot);
  });
}

export function normalizeDraft(
  partial: Partial<ImportBookingDraft> & { clientName?: unknown; date?: unknown },
  index: number,
  defaultYear = new Date().getFullYear(),
  todayISO = getLocalTodayISO()
): ImportBookingDraft {
  const type = normalizeBookingType(partial.type);
  const date = normalizeDateISO(partial.date, defaultYear);
  const rawHours = parseHoursNumber(partial.hours);
  const { timeSlot, derivedHours } = normalizeTimeSlot(partial.timeSlot, rawHours || 2);
  const hours = rawHours > 0 ? rawHours : derivedHours || 2;

  const rawRate = parseCurrencyNumber(partial.finalRate);
  const rawTotal = parseCurrencyNumber(partial.totalAmount);

  let finalRate = rawRate;
  let totalAmount = rawTotal;

  if (finalRate <= 0 && totalAmount > 0 && hours > 0) {
    finalRate = Math.round(totalAmount / hours);
  }
  if (finalRate <= 0) {
    finalRate = getDefaultRateForType(type);
  }
  if (totalAmount <= 0) {
    totalAmount = Math.round(finalRate * hours);
  }

  const advancePaid = Math.max(0, parseCurrencyNumber(partial.advancePaid));
  const status = inferBookingStatus(partial.status, date, todayISO);
  const clientName = String(partial.clientName || "").trim().slice(0, 150) || `Client ${index + 1}`;
  const phoneNumber = normalizePhoneNumber(partial.phoneNumber);
  const customRequests = String(partial.customRequests || "").trim().slice(0, 1000);

  return {
    tempId: partial.tempId || `imp_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 7)}`,
    clientName,
    phoneNumber,
    date,
    timeSlot,
    type,
    hours,
    finalRate,
    totalAmount,
    advancePaid,
    status,
    customRequests,
    originalSubject: partial.originalSubject,
    originalBody: partial.originalBody,
    calendarAlreadyAdded: partial.calendarAlreadyAdded
  };
}

/**
 * Reads an Excel workbook (.xlsx, .xls, .xlsm, .ods) in the browser using SheetJS.
 */
export async function readExcelWorkbook(file: File): Promise<ExcelWorkbookPreview> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: "array",
    cellDates: true,
    raw: true
  });

  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    throw new Error("This Excel file does not contain any worksheets.");
  }

  const sheets: Record<string, unknown[][]> = {};
  const rowCounts: Record<string, number> = {};

  for (const name of sheetNames) {
    const ws = workbook.Sheets[name];
    if (!ws) {
      sheets[name] = [];
      rowCounts[name] = 0;
      continue;
    }
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      raw: true,
      defval: ""
    });
    const nonEmptyRows = rows.filter(
      (r) => Array.isArray(r) && r.some((cell) => String(cell ?? "").trim().length > 0)
    );
    sheets[name] = nonEmptyRows;
    rowCounts[name] = nonEmptyRows.length;
  }

  // Prefer the first sheet that yields parsed booking rows, otherwise the first non-empty sheet
  let bestSheet = sheetNames[0];
  let bestParsedCount = -1;
  for (const name of sheetNames) {
    const count = parseExcelSheetRows(sheets[name]).length;
    if (count > bestParsedCount) {
      bestParsedCount = count;
      bestSheet = name;
    }
  }
  if (bestParsedCount <= 0) {
    const firstNonEmpty = sheetNames.find((n) => rowCounts[n] > 0);
    if (firstNonEmpty) bestSheet = firstNonEmpty;
  }

  return {
    fileName: file.name,
    sheetNames,
    selectedSheet: bestSheet,
    sheets,
    rowCounts
  };
}

interface ExcelColumnMap {
  headerRowIdx: number;
  clientIdx: number;
  dateIdx: number;
  phoneIdx: number;
  slotIdx: number;
  startTimeIdx: number;
  endTimeIdx: number;
  typeIdx: number;
  hoursIdx: number;
  rateIdx: number;
  totalIdx: number;
  advanceIdx: number;
  balanceIdx: number;
  cashIdx: number;
  upiIdx: number;
  paymentModeIdx: number;
  statusIdx: number;
  notesIdx: number;
}

function detectExcelColumns(rows: unknown[][]): ExcelColumnMap | null {
  const maxScan = Math.min(rows.length, 15);
  let bestMap: ExcelColumnMap | null = null;
  let bestScore = 0;

  for (let r = 0; r < maxScan; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    const headers = row.map((c) => String(c ?? "").trim().toLowerCase().replace(/[_-]+/g, " "));

    const findIdx = (pred: (h: string) => boolean) => headers.findIndex((h) => h.length > 0 && pred(h));

    const dateIdx = findIdx((h) => h === "date" || h.includes("booking date") || h.includes("session date") || h.startsWith("date"));
    const clientIdx = findIdx(
      (h) =>
        h.includes("client") ||
        h.includes("band") ||
        h.includes("customer") ||
        h.includes("artist") ||
        h.includes("booked by") ||
        h.includes("party") ||
        h === "name" ||
        h.includes("full name")
    );
    const phoneIdx = findIdx((h) => h.includes("phone") || h.includes("mobile") || h.includes("contact") || h.includes("whatsapp"));
    const slotIdx = findIdx(
      (h) => h.includes("slot") || h.includes("timing") || (h.includes("time") && !h.includes("start") && !h.includes("end"))
    );
    const startTimeIdx = findIdx((h) => h.includes("start") || h === "from" || h === "in time");
    const endTimeIdx = findIdx((h) => h.includes("end") || h === "to" || h === "out time");
    const typeIdx = findIdx(
      (h) =>
        (h.includes("type") || h.includes("mode") || h.includes("session") || h.includes("category") || h.includes("service")) &&
        !h.includes("payment") &&
        !h.includes("pay ")
    );
    const hoursIdx = findIdx((h) => h.includes("hour") || h === "hrs" || h === "hr" || h.includes("duration"));
    const rateIdx = findIdx((h) => h.includes("rate") || h.includes("per hr") || h.includes("price"));
    const totalIdx = findIdx(
      (h) =>
        h.includes("total") ||
        h.includes("final amount") ||
        h.includes("amount paid") ||
        h === "amount" ||
        h === "payment" ||
        h === "paid" ||
        h.includes("bill") ||
        h.includes("revenue") ||
        h.includes("received") ||
        h.includes("fees") ||
        h.includes("charges")
    );
    const advanceIdx = findIdx((h) => h.includes("advance") || h === "adv" || h.includes("deposit"));
    const balanceIdx = findIdx((h) => h.includes("balance") || h.includes("remaining") || h.includes("pending") || h.includes("due"));
    const cashIdx = findIdx((h) => h === "cash" || h.includes("cash paid") || h.includes("cash amount"));
    const upiIdx = findIdx((h) => h.includes("upi") || h.includes("gpay") || h.includes("online") || h.includes("bank") || h.includes("paytm"));
    const paymentModeIdx = findIdx((h) => h.includes("payment mode") || h.includes("pay mode") || h.includes("payment method") || h.includes("paid via") || h.includes("mode of payment"));
    const statusIdx = findIdx((h) => h.includes("status") || h.includes("state"));
    const notesIdx = findIdx((h) => h.includes("note") || h.includes("remark") || h.includes("comment") || h.includes("request") || h.includes("detail"));

    let score = 0;
    if (dateIdx >= 0) score += 3;
    if (clientIdx >= 0) score += 3;
    if (totalIdx >= 0) score += 2;
    if (slotIdx >= 0 || startTimeIdx >= 0) score += 1;
    if (hoursIdx >= 0) score += 1;
    if (typeIdx >= 0) score += 1;
    if (advanceIdx >= 0) score += 1;
    if (cashIdx >= 0 || upiIdx >= 0) score += 2;
    if (phoneIdx >= 0) score += 1;

    if (score > bestScore && (clientIdx >= 0 || dateIdx >= 0) && score >= 4) {
      bestScore = score;
      bestMap = {
        headerRowIdx: r,
        clientIdx,
        dateIdx,
        phoneIdx,
        slotIdx,
        startTimeIdx,
        endTimeIdx,
        typeIdx,
        hoursIdx,
        rateIdx,
        totalIdx,
        advanceIdx,
        balanceIdx,
        cashIdx,
        upiIdx,
        paymentModeIdx,
        statusIdx,
        notesIdx
      };
    }
  }

  return bestMap;
}

/**
 * Parses a 2D array of rows extracted from an Excel worksheet into normalized booking drafts,
 * automatically skipping any rows whose Session Type is not Jam, Karaoke, or Recording.
 */
export function parseExcelSheetRowsWithMeta(
  rows: unknown[][],
  defaultYear = new Date().getFullYear(),
  todayISO = getLocalTodayISO()
): { drafts: ImportBookingDraft[]; skippedNonSessionCount: number } {
  if (!Array.isArray(rows) || rows.length < 2) {
    return { drafts: [], skippedNonSessionCount: 0 };
  }

  const cols = detectExcelColumns(rows);
  if (!cols) {
    return { drafts: [], skippedNonSessionCount: 0 };
  }

  const drafts: ImportBookingDraft[] = [];
  let skippedNonSessionCount = 0;
  let lastValidDateISO: string | null = null;

  for (let i = cols.headerRowIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const getCell = (idx: number): unknown => (idx >= 0 && idx < row.length ? row[idx] : "");
    const getStr = (idx: number): string => String(getCell(idx) ?? "").trim();

    const rawClient = getStr(cols.clientIdx);
    const rawDateCell = getCell(cols.dateIdx);
    const parsedDate = tryParseDateISO(rawDateCell, defaultYear);
    if (parsedDate) {
      lastValidDateISO = parsedDate;
    }

    // Skip footer/summary rows like "Total", "Grand Total", "Monthly Total"
    const rowFirstCells = row
      .slice(0, 4)
      .map((c) => String(c ?? "").trim().toLowerCase())
      .join(" ");
    if (
      /^(grand\s+)?total\b/i.test(rawClient) ||
      /^(sub\s*total|summary|net\s+total)\b/i.test(rawClient) ||
      /\b(grand\s+total|monthly\s+total|total\s+revenue|total\s+collection)\b/i.test(rowFirstCells)
    ) {
      continue;
    }

    const totalFromCol = cols.totalIdx >= 0 ? parseCurrencyNumber(getCell(cols.totalIdx)) : 0;
    const advanceVal = cols.advanceIdx >= 0 ? parseCurrencyNumber(getCell(cols.advanceIdx)) : 0;
    const balanceVal = cols.balanceIdx >= 0 ? parseCurrencyNumber(getCell(cols.balanceIdx)) : 0;
    const cashVal = cols.cashIdx >= 0 ? parseCurrencyNumber(getCell(cols.cashIdx)) : 0;
    const upiVal = cols.upiIdx >= 0 ? parseCurrencyNumber(getCell(cols.upiIdx)) : 0;

    let resolvedTotal = totalFromCol;
    if (resolvedTotal <= 0 && cashVal + upiVal > 0) {
      resolvedTotal = cashVal + upiVal;
    }
    if (resolvedTotal <= 0 && advanceVal + balanceVal > 0) {
      resolvedTotal = advanceVal + balanceVal;
    }

    // Skip blank or non-booking separator rows
    if (!rawClient && resolvedTotal <= 0) {
      continue;
    }
    if (!parsedDate && !lastValidDateISO && !rawClient) {
      continue;
    }

    // Strictly skip anything other than Jam, Karaoke, or Recording when a Session Type value is specified
    let typeVal: BookingType = "Jam";
    if (cols.typeIdx >= 0) {
      const rawTypeStr = getStr(cols.typeIdx);
      if (rawTypeStr) {
        const strictType = matchStrictBookingType(rawTypeStr);
        if (!strictType) {
          skippedNonSessionCount += 1;
          continue;
        }
        typeVal = strictType;
      }
    }

    const dateISO = parsedDate || lastValidDateISO || todayISO;

    // Build time slot from either combined slot column or Start + End columns
    let rawSlot: unknown = getCell(cols.slotIdx);
    if ((!rawSlot || String(rawSlot).trim() === "") && cols.startTimeIdx >= 0) {
      const startM = parseSingleTimeToMinutes(getCell(cols.startTimeIdx));
      const endM = cols.endTimeIdx >= 0 ? parseSingleTimeToMinutes(getCell(cols.endTimeIdx)) : null;
      if (startM !== null && endM !== null) {
        rawSlot = `${formatMinutesTo12Hour(startM)} - ${formatMinutesTo12Hour(endM)}`;
      } else if (startM !== null) {
        rawSlot = formatMinutesTo12Hour(startM);
      }
    }

    const hoursVal = cols.hoursIdx >= 0 ? parseHoursNumber(getCell(cols.hoursIdx)) : 0;
    const rateVal = cols.rateIdx >= 0 ? parseCurrencyNumber(getCell(cols.rateIdx)) : 0;
    const statusRaw = cols.statusIdx >= 0 ? getCell(cols.statusIdx) : "";

    // Assemble payment breakdown & remarks into customRequests so Timeline shows payment info clearly
    const noteParts: string[] = [];
    const baseNote = getStr(cols.notesIdx);
    if (baseNote) noteParts.push(baseNote);
    const payMode = getStr(cols.paymentModeIdx);
    if (payMode) noteParts.push(`Payment: ${payMode}`);
    if (cashVal > 0 || upiVal > 0) {
      const splitBits: string[] = [];
      if (cashVal > 0) splitBits.push(`Cash ₹${cashVal.toLocaleString()}`);
      if (upiVal > 0) splitBits.push(`UPI/Online ₹${upiVal.toLocaleString()}`);
      noteParts.push(splitBits.join(", "));
    }

    drafts.push(
      normalizeDraft(
        {
          clientName: rawClient || `Studio Client ${drafts.length + 1}`,
          phoneNumber: cols.phoneIdx >= 0 ? normalizePhoneNumber(getCell(cols.phoneIdx)) : "",
          date: dateISO,
          timeSlot: rawSlot ? String(rawSlot) : "",
          type: typeVal,
          hours: hoursVal,
          finalRate: rateVal,
          totalAmount: resolvedTotal,
          advancePaid: advanceVal,
          status: inferBookingStatus(statusRaw, dateISO, todayISO),
          customRequests: noteParts.join(" · ")
        },
        drafts.length,
        defaultYear,
        todayISO
      )
    );
  }

  return {
    drafts: sortDraftsChronologically(drafts),
    skippedNonSessionCount
  };
}

/**
 * Parses a 2D array of rows extracted from an Excel worksheet into normalized booking drafts.
 */
export function parseExcelSheetRows(
  rows: unknown[][],
  defaultYear = new Date().getFullYear(),
  todayISO = getLocalTodayISO()
): ImportBookingDraft[] {
  return parseExcelSheetRowsWithMeta(rows, defaultYear, todayISO).drafts;
}

/**
 * Serializes an Excel sheet 2D array into clean tab-separated text for AI fallback parsing.
 */
export function excelRowsToText(rows: unknown[][], defaultYear = new Date().getFullYear()): string {
  return rows
    .slice(0, 300)
    .map((row) =>
      row
        .map((cell) => {
          if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
            return tryParseDateISO(cell, defaultYear) || cell.toISOString().slice(0, 10);
          }
          return String(cell ?? "").replace(/[\r\n\t]+/g, " ").trim();
        })
        .join("\t")
        .trimEnd()
    )
    .filter((line) => line.trim().length > 0)
    .join("\n");
}

/**
 * Deterministically parses JAM JUNCTION booking confirmation logs (such as Timeline copy exports
 * or Gmail booking confirmations).
 */
export function parseJamJunctionLogBlocks(
  rawText: string,
  defaultYear = new Date().getFullYear(),
  todayISO = getLocalTodayISO()
): ImportBookingDraft[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  let blocks: string[] = [];
  if (/^Band:\s*/im.test(normalized)) {
    blocks = normalized
      .split(/(?=^Band:\s*)/im)
      .map((b) => b.trim())
      .filter((b) => b.length > 0 && /^Band:\s*/im.test(b));
  } else if (/Client\s*\/\s*Band\s*Name:/i.test(normalized)) {
    blocks = normalized
      .split(/(?=Booking Confirmed\s*[—–-]\s*JAM JUNCTION|Client\s*\/\s*Band\s*Name:)/i)
      .map((b) => b.trim())
      .filter((b) => /Client\s*\/\s*Band\s*Name:/i.test(b));
  }

  if (blocks.length === 0) return [];

  const drafts: ImportBookingDraft[] = [];

  blocks.forEach((block, idx) => {
    const clientMatch =
      block.match(/Client\s*\/\s*Band\s*Name:\s*([^\n]+)/i) ||
      block.match(/^Band:\s*([^\n]+)/im);
    const phoneMatch =
      block.match(/Contact\s*Phone:\s*([^\n]+)/i) ||
      block.match(/^Mobile:\s*([^\n]+)/im) ||
      block.match(/Phone(?:\s*Number)?:\s*([^\n]+)/i);
    const dateMatch = block.match(/(?:📅\s*)?Date:\s*([^\n]+)/i);
    const slotMatch = block.match(/(?:🕒\s*)?(?:Time\s*)?Slot:\s*([^\n]+)/i);
    const durationMatch =
      block.match(/(?:⏱️?\s*)?Duration:\s*([^\n]+)/i) ||
      block.match(/Timings:\s*(\d+(?:\.\d+)?)\s*h/i);
    const sessionTypeMatch =
      block.match(/(?:🎸\s*)?Session\s*(?:Type|Mode):\s*([^\n]+)/i) ||
      block.match(/Booking\s*Confirmed\s*\(([^,]+)/i);
    const rateMatch = block.match(/@\s*₹?\s*([0-9,]+)\s*\/?\s*hr/i);
    const totalMatch =
      block.match(/(?:🎧\s*)?Total\s*(?:Bill|Amount):\s*₹?\s*([0-9,]+)/i) ||
      block.match(/^Total:\s*₹?\s*([0-9,]+)/im) ||
      block.match(/^Paid:\s*₹?\s*([0-9,]+)/im);
    const advanceMatch = block.match(/(?:💳\s*)?Advance\s*Paid:\s*₹?\s*([0-9,]+)/i);
    const statusMatch = block.match(/(?:📌\s*)?Status:\s*([^\n]+)/i);
    const notesMatch = block.match(/(?:📝\s*)?(?:Notes|Requests|Special Requests):\s*([^\n]+)/i);
    const subjectMatch = block.match(/^Subject:\s*([^\n]+)/im);
    const calAdded = /Google Calendar Event:\s*Added/i.test(block);

    const clientName = clientMatch?.[1]?.trim();
    const dateRaw = dateMatch?.[1]?.trim();
    if (!clientName || !dateRaw) return;

    const bodyStart = block.indexOf("Booking Confirmed");
    const originalBody = bodyStart >= 0 ? block.slice(bodyStart).trim() : block;

    drafts.push(
      normalizeDraft(
        {
          clientName,
          phoneNumber: phoneMatch?.[1]?.trim() || "",
          date: dateRaw,
          timeSlot: slotMatch?.[1]?.trim() || "",
          type: normalizeBookingType(sessionTypeMatch?.[1]),
          hours: parseHoursNumber(durationMatch?.[1]),
          finalRate: parseCurrencyNumber(rateMatch?.[1]),
          totalAmount: parseCurrencyNumber(totalMatch?.[1]),
          advancePaid: parseCurrencyNumber(advanceMatch?.[1]),
          status: inferBookingStatus(statusMatch?.[1], normalizeDateISO(dateRaw, defaultYear), todayISO),
          customRequests: notesMatch?.[1]?.trim() || "",
          originalSubject: subjectMatch?.[1]?.trim(),
          originalBody,
          calendarAlreadyAdded: calAdded
        },
        idx,
        defaultYear,
        todayISO
      )
    );
  });

  return drafts;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsvBookingsWithMeta(
  rawText: string,
  defaultYear = new Date().getFullYear(),
  todayISO = getLocalTodayISO()
): { drafts: ImportBookingDraft[]; skippedNonSessionCount: number } {
  const cleaned = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  const lines = cleaned.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { drafts: [], skippedNonSessionCount: 0 };

  const grid = lines.map((line) => parseCsvLine(line));
  return parseExcelSheetRowsWithMeta(grid, defaultYear, todayISO);
}

/**
 * Parses CSV files (including reports exported directly from JAM JUNCTION Revenue Analytics).
 */
export function parseCsvBookings(
  rawText: string,
  defaultYear = new Date().getFullYear(),
  todayISO = getLocalTodayISO()
): ImportBookingDraft[] {
  return parseCsvBookingsWithMeta(rawText, defaultYear, todayISO).drafts;
}

/**
 * Extracts bookings from raw plain text, WhatsApp messages, notes, JAM JUNCTION logs, or CSV.
 * Uses instant structured parsers for exact JAM JUNCTION logs and CSVs, and server-side Gemini
 * extraction (/api/parse-bookings) for freeform WhatsApp chats & plain-text notes.
 */
export async function extractBookingsFromRawText(
  rawText: string,
  options?: {
    defaultYear?: number;
    todayISO?: string;
    forceAI?: boolean;
  }
): Promise<ParseResult> {
  const defaultYear = options?.defaultYear ?? new Date().getFullYear();
  const todayISO = options?.todayISO ?? getLocalTodayISO();
  const trimmed = rawText.trim();

  if (!trimmed) {
    throw new Error("Please upload an Excel/CSV sheet or paste booking notes first.");
  }

  if (!options?.forceAI) {
    const structuredDrafts = parseJamJunctionLogBlocks(trimmed, defaultYear, todayISO);
    if (structuredDrafts.length > 0) {
      return {
        drafts: sortDraftsChronologically(structuredDrafts),
        method: "structured-log",
        skippedNonSessionCount: 0
      };
    }

    const csvParsed = parseCsvBookingsWithMeta(trimmed, defaultYear, todayISO);
    if (csvParsed.drafts.length > 0) {
      return {
        drafts: sortDraftsChronologically(csvParsed.drafts),
        method: "csv",
        skippedNonSessionCount: csvParsed.skippedNonSessionCount
      };
    }
  }

  const res = await fetch("/api/parse-bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      rawText: trimmed,
      defaultYear,
      todayISO
    })
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof payload?.error === "string" && payload.error.trim()
        ? payload.error
        : `Could not extract bookings (HTTP ${res.status}).`
    );
  }

  const rawItems = Array.isArray(payload?.bookings) ? payload.bookings : [];
  let skippedNonSessionCount = 0;
  const normalizedDrafts: ImportBookingDraft[] = [];

  for (const rawItem of rawItems) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const item = rawItem as Record<string, unknown>;
    const rawTypeStr = typeof item.type === "string" ? item.type.trim() : "";
    let resolvedType: BookingType = "Jam";
    if (rawTypeStr) {
      const strict = matchStrictBookingType(rawTypeStr);
      if (!strict) {
        skippedNonSessionCount += 1;
        continue;
      }
      resolvedType = strict;
    }

    normalizedDrafts.push(
      normalizeDraft(
        {
          clientName: typeof item.clientName === "string" ? item.clientName : "",
          phoneNumber: typeof item.phoneNumber === "string" ? item.phoneNumber : "",
          date: typeof item.date === "string" ? item.date : "",
          timeSlot: typeof item.timeSlot === "string" ? item.timeSlot : "",
          type: resolvedType,
          hours: parseHoursNumber(item.hours),
          finalRate: parseCurrencyNumber(item.finalRate),
          totalAmount: parseCurrencyNumber(item.totalAmount),
          advancePaid: parseCurrencyNumber(item.advancePaid),
          status: inferBookingStatus(item.status, normalizeDateISO(item.date, defaultYear), todayISO),
          customRequests: typeof item.customRequests === "string" ? item.customRequests : ""
        },
        normalizedDrafts.length,
        defaultYear,
        todayISO
      )
    );
  }

  if (normalizedDrafts.length === 0) {
    throw new Error("No Jam, Karaoke, or Recording bookings were detected in that data.");
  }

  return {
    drafts: sortDraftsChronologically(normalizedDrafts),
    method: "gemini-ai",
    skippedNonSessionCount
  };
}

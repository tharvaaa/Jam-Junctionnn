/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BookingStatus, BookingType } from "../types";

export const RECOVERED_BOOKINGS_ASSET_PATH = "/assets/aistudio/data_cfd594d6.txt";
export const RECOVERED_BATCH_MARKER = "data_cfd594d6.txt";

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
  method: "structured-log" | "csv" | "gemini-ai";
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

export function normalizeBookingType(raw?: unknown): BookingType {
  const s = String(raw || "").toLowerCase();
  if (s.includes("karaoke")) return "Karaoke";
  if (s.includes("record")) return "Recording";
  return "Jam";
}

export function normalizePhoneNumber(raw?: unknown): string {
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
  const str = String(raw || "").replace(/[₹,\s]/g, "");
  const match = str.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const val = parseFloat(match[1]);
  return Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
}

export function parseHoursNumber(raw?: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.max(0.25, Math.min(24, Math.round(raw * 100) / 100));
  }
  const str = String(raw || "");
  const match = str.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const val = parseFloat(match[1]);
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.max(0.25, Math.min(24, Math.round(val * 100) / 100));
}

function parseSingleTimeToMinutes(raw: string): number | null {
  const cleaned = raw.trim().replace(/\./g, ":");
  const match12 = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = parseInt(match12[2] || "0", 10);
    const period = match12[3].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (period === "AM") h = h === 12 ? 0 : h;
    else h = h === 12 ? 12 : h + 12;
    return h * 60 + m;
  }
  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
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

export function normalizeDateISO(raw?: unknown, defaultYear = new Date().getFullYear()): string {
  const s = String(raw || "").trim();
  if (!s) return getLocalTodayISO();

  const isoMatch = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, "0");
    const d = isoMatch[3].padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const dmyMatch = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, "0");
    const m = dmyMatch[2].padStart(2, "0");
    let y = dmyMatch[3];
    if (y.length === 2) y = `20${y}`;
    return `${y}-${m}-${d}`;
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const yyyy = /\b\d{4}\b/.test(s) ? parsed.getFullYear() : defaultYear;
    const mm = String(parsed.getMonth() + 1).padStart(2, "0");
    const dd = String(parsed.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  return getLocalTodayISO();
}

export function inferBookingStatus(rawStatus: unknown, dateISO: string, todayISO = getLocalTodayISO()): BookingStatus {
  const s = String(rawStatus || "").toLowerCase().trim();
  if (s.includes("cancel")) return "Cancelled";
  if (s.includes("live")) return "Live Now";
  if (s.includes("complet") || s.includes("done") || s.includes("settled")) return "Completed";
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
 * Deterministically parses JAM JUNCTION booking confirmation logs (such as Timeline copy exports
 * or Gmail booking confirmations like data_cfd594d6.txt).
 */
export function parseJamJunctionLogBlocks(
  rawText: string,
  defaultYear = new Date().getFullYear(),
  todayISO = getLocalTodayISO()
): ImportBookingDraft[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // Split blocks starting at "Band:" or "Booking Confirmed — JAM JUNCTION" / "Client / Band Name:"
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

/**
 * Parses CSV files (including reports exported directly from JAM JUNCTION Revenue Analytics).
 */
export function parseCsvBookings(
  rawText: string,
  defaultYear = new Date().getFullYear(),
  todayISO = getLocalTodayISO()
): ImportBookingDraft[] {
  const cleaned = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  const lines = cleaned.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headerCells = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const clientIdx = headerCells.findIndex((h) => h.includes("client") || h.includes("band") || h === "name");
  const dateIdx = headerCells.findIndex((h) => h.includes("date"));

  if (clientIdx === -1 || dateIdx === -1) return [];

  const phoneIdx = headerCells.findIndex((h) => h.includes("phone") || h.includes("mobile"));
  const slotIdx = headerCells.findIndex((h) => h.includes("slot") || h.includes("time"));
  const typeIdx = headerCells.findIndex((h) => h.includes("type") || h.includes("mode"));
  const hoursIdx = headerCells.findIndex((h) => h.includes("hour") || h.includes("duration"));
  const rateIdx = headerCells.findIndex((h) => h.includes("rate"));
  const totalIdx = headerCells.findIndex((h) => h.includes("total") || h.includes("amount") || h.includes("paid"));
  const advanceIdx = headerCells.findIndex((h) => h.includes("advance"));
  const statusIdx = headerCells.findIndex((h) => h.includes("status"));
  const reqIdx = headerCells.findIndex((h) => h.includes("request") || h.includes("note"));

  const drafts: ImportBookingDraft[] = [];

  for (let i = 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    const clientName = (row[clientIdx] || "").trim();
    const dateVal = (row[dateIdx] || "").trim();

    // Skip TOTAL summary rows from exported CSVs
    if (!clientName || /^total\b/i.test(clientName) || !dateVal) {
      continue;
    }

    drafts.push(
      normalizeDraft(
        {
          clientName,
          phoneNumber: phoneIdx >= 0 ? row[phoneIdx] : "",
          date: dateVal,
          timeSlot: slotIdx >= 0 ? row[slotIdx] : "",
          type: normalizeBookingType(typeIdx >= 0 ? row[typeIdx] : "Jam"),
          hours: hoursIdx >= 0 ? parseHoursNumber(row[hoursIdx]) : 0,
          finalRate: rateIdx >= 0 ? parseCurrencyNumber(row[rateIdx]) : 0,
          totalAmount: totalIdx >= 0 ? parseCurrencyNumber(row[totalIdx]) : 0,
          advancePaid: advanceIdx >= 0 ? parseCurrencyNumber(row[advanceIdx]) : 0,
          status: statusIdx >= 0 ? (row[statusIdx] as BookingStatus) : undefined,
          customRequests: reqIdx >= 0 ? row[reqIdx] : ""
        },
        drafts.length,
        defaultYear,
        todayISO
      )
    );
  }

  return drafts;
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
    throw new Error("Please paste booking messages or upload a text/CSV file first.");
  }

  if (!options?.forceAI) {
    const structuredDrafts = parseJamJunctionLogBlocks(trimmed, defaultYear, todayISO);
    if (structuredDrafts.length > 0) {
      return {
        drafts: sortDraftsChronologically(structuredDrafts),
        method: "structured-log"
      };
    }

    const csvDrafts = parseCsvBookings(trimmed, defaultYear, todayISO);
    if (csvDrafts.length > 0) {
      return {
        drafts: sortDraftsChronologically(csvDrafts),
        method: "csv"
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
  const normalizedDrafts = rawItems
    .filter((item: unknown) => item && typeof item === "object")
    .map((item: Record<string, unknown>, idx: number) =>
      normalizeDraft(
        {
          clientName: typeof item.clientName === "string" ? item.clientName : "",
          phoneNumber: typeof item.phoneNumber === "string" ? item.phoneNumber : "",
          date: typeof item.date === "string" ? item.date : "",
          timeSlot: typeof item.timeSlot === "string" ? item.timeSlot : "",
          type: normalizeBookingType(item.type),
          hours: parseHoursNumber(item.hours),
          finalRate: parseCurrencyNumber(item.finalRate),
          totalAmount: parseCurrencyNumber(item.totalAmount),
          advancePaid: parseCurrencyNumber(item.advancePaid),
          status: inferBookingStatus(item.status, normalizeDateISO(item.date, defaultYear), todayISO),
          customRequests: typeof item.customRequests === "string" ? item.customRequests : ""
        },
        idx,
        defaultYear,
        todayISO
      )
    );

  if (normalizedDrafts.length === 0) {
    throw new Error("No bookings were detected in that text. Check the text or add rows manually.");
  }

  return {
    drafts: sortDraftsChronologically(normalizedDrafts),
    method: "gemini-ai"
  };
}

/**
 * Loads the user's attached recovered bookings file directly from /assets/aistudio/data_cfd594d6.txt.
 */
export async function fetchRecoveredBookingsAsset(): Promise<string> {
  const res = await fetch(RECOVERED_BOOKINGS_ASSET_PATH);
  if (!res.ok) {
    throw new Error("Could not load the uploaded recovery file.");
  }
  return res.text();
}

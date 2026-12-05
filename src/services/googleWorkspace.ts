/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Booking } from "../types";
import {
  ALLOWED_ADMIN_EMAILS,
  clearCachedWorkspaceToken,
  getCachedWorkspaceToken,
  refreshWorkspaceAccessToken
} from "../firebase";

export interface WorkspaceDispatchResult {
  gmailSent: boolean;
  calendarCreated: boolean;
  calendarHtmlLink?: string;
  errors: string[];
}

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function toBase64UrlUtf8(str: string): string {
  return toBase64Utf8(str)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function formatTimezoneOffset(dateObj: Date): string {
  const offsetMinutes = -dateObj.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absMins = Math.abs(offsetMinutes);
  const hh = String(Math.floor(absMins / 60)).padStart(2, "0");
  const mm = String(absMins % 60).padStart(2, "0");
  return `${sign}${hh}:${mm}`;
}

function parseTimePart(raw: string, fallbackHour: number, fallbackMinute: number): { hour: number; minute: number } {
  const match12 = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = parseInt(match12[2], 10);
    const period = match12[3].toUpperCase();
    if (period === "AM") {
      h = h === 12 ? 0 : h;
    } else {
      h = h === 12 ? 12 : h + 12;
    }
    return { hour: h, minute: m };
  }

  const match24 = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    return { hour: parseInt(match24[1], 10), minute: parseInt(match24[2], 10) };
  }

  return { hour: fallbackHour, minute: fallbackMinute };
}

function buildBookingStartEndISO(booking: Booking): {
  startDateTime: string;
  endDateTime: string;
  timeZone: string;
} {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
  const parts = (booking.timeSlot || "2:00 PM - 4:00 PM").split("-").map((s) => s.trim());
  const { hour: sh, minute: sm } = parseTimePart(parts[0] || "", 14, 0);
  const { hour: eh, minute: em } = parseTimePart(parts[1] || "", 16, 0);

  const [y, m, d] = booking.date.split("-").map(Number);

  const startDate = new Date(y, (m || 1) - 1, d || 1, sh, sm, 0);
  const endDate = new Date(y, (m || 1) - 1, d || 1, eh, em, 0);

  // If end time is earlier or equal to start time (overnight session), advance endDate by 1 day
  if (endDate.getTime() <= startDate.getTime()) {
    endDate.setDate(endDate.getDate() + 1);
  }

  const pad = (n: number) => String(n).padStart(2, "0");
  const toLocalISO = (dt: Date) =>
    `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}:00${formatTimezoneOffset(dt)}`;

  return {
    startDateTime: toLocalISO(startDate),
    endDateTime: toLocalISO(endDate),
    timeZone
  };
}

export async function sendCustomEmailViaGmail(params: {
  to: string[];
  subject: string;
  body: string;
  accessToken?: string;
}): Promise<void> {
  let token = params.accessToken || getCachedWorkspaceToken();
  if (!token) {
    token = await refreshWorkspaceAccessToken();
  }

  const cleanRecipients = Array.from(
    new Set(
      params.to
        .map((email) => email.trim())
        .filter((email) => email.length > 0 && email.includes("@"))
    )
  );
  const recipients = (cleanRecipients.length > 0 ? cleanRecipients : [...ALLOWED_ADMIN_EMAILS]).join(", ");
  const encodedSubject = `=?UTF-8?B?${toBase64Utf8(params.subject)}?=`;
  const normalizedBody = params.body.replace(/\r?\n/g, "\r\n");

  const rawEmail = [
    `To: ${recipients}`,
    `Subject: ${encodedSubject}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    toBase64Utf8(normalizedBody)
  ].join("\r\n");

  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      raw: toBase64UrlUtf8(rawEmail)
    })
  });

  if (res.status === 401) {
    clearCachedWorkspaceToken();
    throw new Error("Gmail authorization expired. Please click 'Sync Gmail & Cal' to reconnect.");
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`Gmail API error (${res.status}): ${errBody || res.statusText}`);
  }
}

export async function sendBookingViaGmail(
  booking: Booking,
  accessToken: string
): Promise<void> {
  const advancePaid = Math.max(0, booking.advancePaid || 0);
  const remainingAmount = Math.max(0, booking.totalAmount - advancePaid);
  const subjectText = `JAM JUNCTION Booking: ${booking.clientName} (${booking.date}, ${booking.timeSlot})`;
  const bodyLines = [
    `New Studio Booking Confirmed — JAM JUNCTION`,
    ``,
    `Band / Client Name: ${booking.clientName}`,
    `Phone Number: ${booking.phoneNumber || "Not provided"}`,
    `Date: ${booking.date}`,
    `Time Slot: ${booking.timeSlot}`,
    `Duration: ${booking.hours} Hour${booking.hours !== 1 ? "s" : ""}`,
    `Session Mode: ${booking.type}`,
    `Hourly Rate: ₹${booking.finalRate}/hr`,
    `Total Amount: ₹${booking.totalAmount.toLocaleString()}`,
    `Advance Paid: ₹${advancePaid.toLocaleString()}`,
    `Remaining to Collect: ₹${remainingAmount.toLocaleString()}`,
    ``,
    `Synced to all authorized studio accounts (${ALLOWED_ADMIN_EMAILS.join(", ")}) and Google Calendar.`
  ];

  await sendCustomEmailViaGmail({
    to: [...ALLOWED_ADMIN_EMAILS],
    subject: subjectText,
    body: bodyLines.join("\n"),
    accessToken
  });
}

export async function createBookingCalendarEvent(
  booking: Booking,
  accessToken: string
): Promise<{ htmlLink?: string }> {
  const { startDateTime, endDateTime, timeZone } = buildBookingStartEndISO(booking);
  const advancePaid = Math.max(0, booking.advancePaid || 0);
  const remainingAmount = Math.max(0, booking.totalAmount - advancePaid);

  const eventPayload = {
    summary: `JAM JUNCTION: ${booking.clientName} (${booking.type})`,
    location: "JAM JUNCTION Studio",
    description: [
      `Band / Client: ${booking.clientName}`,
      `Phone: ${booking.phoneNumber || "Not provided"}`,
      `Session Type: ${booking.type}`,
      `Time Slot: ${booking.timeSlot} (${booking.hours} hrs)`,
      `Rate: ₹${booking.finalRate}/hr`,
      `Total Bill: ₹${booking.totalAmount.toLocaleString()}`,
      `Advance Paid: ₹${advancePaid.toLocaleString()}`,
      `Remaining to Collect: ₹${remainingAmount.toLocaleString()}`,
      `Studio Owners: ${ALLOWED_ADMIN_EMAILS.join(", ")}`
    ].join("\n"),
    start: {
      dateTime: startDateTime,
      timeZone
    },
    end: {
      dateTime: endDateTime,
      timeZone
    },
    attendees: ALLOWED_ADMIN_EMAILS.map((email) => ({ email })),
    guestsCanModify: true,
    guestsCanInviteOthers: true,
    reminders: {
      useDefault: true
    }
  };

  const res = await fetch(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(eventPayload)
    }
  );

  if (res.status === 401) {
    clearCachedWorkspaceToken();
    throw new Error("Google Calendar authorization expired. Please click 'Sync Gmail & Cal' to reconnect.");
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`Google Calendar API error (${res.status}): ${errBody || res.statusText}`);
  }

  const data = await res.json();
  return { htmlLink: data.htmlLink };
}

export async function dispatchBookingToAdmins(
  booking: Booking,
  options: { sendGmail: boolean; addCalendar: boolean }
): Promise<WorkspaceDispatchResult> {
  const errors: string[] = [];
  let gmailSent = false;
  let calendarCreated = false;
  let calendarHtmlLink: string | undefined;

  let token = getCachedWorkspaceToken();
  if (!token) {
    token = await refreshWorkspaceAccessToken();
  }

  if (options.sendGmail) {
    try {
      await sendBookingViaGmail(booking, token);
      gmailSent = true;
    } catch (err: unknown) {
      errors.push(err instanceof Error ? err.message : "Failed to send Gmail notification.");
    }
  }

  if (options.addCalendar) {
    try {
      const calRes = await createBookingCalendarEvent(booking, token);
      calendarCreated = true;
      calendarHtmlLink = calRes.htmlLink;
    } catch (err: unknown) {
      errors.push(err instanceof Error ? err.message : "Failed to create Google Calendar event.");
    }
  }

  return {
    gmailSent,
    calendarCreated,
    calendarHtmlLink,
    errors
  };
}

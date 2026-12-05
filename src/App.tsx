/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from "react";
import { Booking, StudioNote, EmailLog, BookingStatus, AuditAction, AuditEntity, AuditLog } from "./types";
import InteractiveBackground from "./components/InteractiveBackground";
import BookingEntry, { BookingSyncOptions } from "./components/BookingEntry";
import DailySchedule from "./components/DailySchedule";
import RevenueAnalytics from "./components/RevenueAnalytics";
import StudioNotes from "./components/StudioNotes";
import LogTimeline from "./components/LogTimeline";
import ActivityLog from "./components/ActivityLog";
import LegalPage from "./components/LegalPage";
import LoginPage from "./components/LoginPage";
import ImportBookingsModal, {
  BulkImportProgress,
  BulkImportResult
} from "./components/ImportBookingsModal";
import { createBookingCalendarEvent, dispatchBookingToAdmins } from "./services/googleWorkspace";
import { ImportBookingDraft, getLocalTodayISO, parseCsvBookingsWithMeta } from "./services/bookingImportParser";
import {
  db,
  auth,
  testConnection,
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  limit,
  serverTimestamp,
  normalizeTimestamp,
  logFirestoreError,
  OperationType,
  ADMIN_EMAIL,
  ALLOWED_ADMIN_EMAILS,
  onAuthStateChanged,
  isAllowedAdminEmail,
  loginWithGoogle,
  logoutAdmin,
  getCachedWorkspaceToken,
  refreshWorkspaceAccessToken,
  preloadGoogleIdentityServices,
  User
} from "./firebase";

import {
  Calendar,
  Sliders,
  IndianRupee,
  BookOpen,
  Mail,
  RefreshCw,
  LogOut,
  Disc3,
  Sun,
  Moon,
  ClipboardList
} from "lucide-react";

function getLegalPageFromLocation(): "privacy" | "terms" | null {
  if (typeof window === "undefined") return null;
  const p = window.location.pathname.toLowerCase().replace(/\/+$/, "");
  const h = window.location.hash.toLowerCase();
  if (p === "/privacy" || p === "/privacy.html" || p === "/privacy-policy" || h === "#/privacy") {
    return "privacy";
  }
  if (p === "/terms" || p === "/terms.html" || p === "/terms-of-service" || h === "#/terms") {
    return "terms";
  }
  return null;
}

function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

type AppTabId = "entry" | "schedule" | "timeline" | "revenue" | "notes" | "activity";

export default function App() {
  const [legalPage, setLegalPage] = useState<"privacy" | "terms" | null>(() => getLegalPageFromLocation());

  const navigateLegal = (target: "privacy" | "terms" | null) => {
    setLegalPage(target);
    if (typeof window !== "undefined") {
      const nextUrl = target === "privacy" ? "/privacy" : target === "terms" ? "/terms" : "/";
      window.history.pushState({}, "", nextUrl);
    }
  };

  // System-aware Dark Mode (matches OS theme automatically on open; manual toggle overrides for session)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => getSystemPrefersDark());
  const manualThemeOverrideRef = useRef(false);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", isDarkMode);
      document.documentElement.style.colorScheme = isDarkMode ? "dark" : "light";
    }
  }, [isDarkMode]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = (event: MediaQueryListEvent) => {
      if (!manualThemeOverrideRef.current) {
        setIsDarkMode(event.matches);
      }
    };
    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, []);

  const handleToggleDarkMode = () => {
    manualThemeOverrideRef.current = true;
    setIsDarkMode((prev) => !prev);
  };

  // Cloud Firestore real-time state (single source of truth — zero localStorage fallback)
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notes, setNotes] = useState<StudioNote[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Navigation tabs: Bookings, Live Schedule, Timeline, Revenue Analytics, Studio Scratchpad, Activity Log
  const [activeTab, setActiveTab] = useState<AppTabId>("entry");

  // Firebase Auth & Google Workspace OAuth State
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [googleSessionEmail, setGoogleSessionEmail] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [hasWorkspaceToken, setHasWorkspaceToken] = useState<boolean>(() => !!getCachedWorkspaceToken());

  const isCloudAuthed = !!(currentUser && isAllowedAdminEmail(currentUser.email) && currentUser.emailVerified);
  const isAuthenticated = isCloudAuthed || isAllowedAdminEmail(googleSessionEmail);
  const supervisorEmail = currentUser?.email || googleSessionEmail || ADMIN_EMAIL;

  // Import Excel / booking data modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // One-time Firestore sync guards for the attached weekly CSV batch (Timeline & Revenue only)
  const bookingsLoadedRef = useRef(false);
  const mailLoadedRef = useRef(false);
  const latestBookingsRef = useRef<Booking[]>([]);
  const latestEmailLogsRef = useRef<EmailLog[]>([]);
  const attachedCsvSyncedRef = useRef(false);

  // Toast notification feedback
  const [activeToast, setActiveToast] = useState<{ id: string; message: string; type: "success" | "info" } | null>(null);
  const firestoreNoticeShownRef = useRef(false);

  const showToast = (message: string, type: "success" | "info" = "success") => {
    const id = Math.random().toString();
    setActiveToast({ id, message, type });
    setTimeout(() => {
      setActiveToast((current) => (current?.id === id ? null : current));
    }, 5500);
  };

  const reportFirestoreError = (err: unknown, op: OperationType, path: string, fallbackMsg: string) => {
    const info = logFirestoreError(err, op, path);
    const isPerm =
      info.error.toLowerCase().includes("permission") ||
      info.error.toLowerCase().includes("insufficient");
    if (isPerm) {
      if (!firestoreNoticeShownRef.current || op !== OperationType.LIST) {
        firestoreNoticeShownRef.current = true;
        showToast(
          "Firestore permissions blocked this action on jam-junction-a1a99. Please allow authorized studio emails in Firestore Rules.",
          "info"
        );
      }
      return;
    }
    showToast(fallbackMsg, "info");
  };

  // Append-only per-account Activity Log writer (non-blocking so primary actions never stall)
  const recordAuditLog = (entry: {
    action: AuditAction;
    entity: AuditEntity;
    entityId?: string;
    targetName: string;
    summary: string;
    changes?: string[];
  }) => {
    const actorEmail = (currentUser?.email || googleSessionEmail || supervisorEmail || ADMIN_EMAIL)
      .trim()
      .slice(0, 200);
    const actorName = (currentUser?.displayName || "").trim().slice(0, 120);
    const cleanChanges = (entry.changes || [])
      .filter((c) => typeof c === "string" && c.trim().length > 0)
      .slice(0, 20)
      .map((c) => c.trim().slice(0, 240));

    const payload: Record<string, unknown> = {
      actorEmail,
      action: entry.action,
      entity: entry.entity,
      targetName: (entry.targetName || "Studio Item").trim().slice(0, 180),
      summary: (entry.summary || "").trim().slice(0, 600),
      createdAt: serverTimestamp()
    };
    if (actorName) payload.actorName = actorName;
    if (entry.entityId) payload.entityId = entry.entityId.slice(0, 128);
    if (cleanChanges.length > 0) payload.changes = cleanChanges;

    addDoc(collection(db, "audit_logs"), payload).catch((err) => {
      console.error("Audit log write skipped:", err);
    });
  };

  // 1. Firebase Auth & Google Workspace Listener + Popstate Handler
  useEffect(() => {
    preloadGoogleIdentityServices().catch(() => {});

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        if (isAllowedAdminEmail(user.email) && user.emailVerified) {
          setCurrentUser(user);
          setGoogleSessionEmail(user.email || null);
          setAuthError(null);
          setHasWorkspaceToken(!!getCachedWorkspaceToken());
        } else {
          const deniedEmail = user.email || "Unknown account";
          await logoutAdmin().catch(() => {});
          setCurrentUser(null);
          setGoogleSessionEmail(null);
          setHasWorkspaceToken(false);
          setBookings([]);
          setNotes([]);
          setEmailLogs([]);
          setAuditLogs([]);
          setAuthError(`Access Denied: "${deniedEmail}" is not authorized to access JAM JUNCTION.`);
        }
      } else {
        setCurrentUser(null);
      }
      setAuthReady(true);
    });

    const handlePopState = () => {
      setLegalPage(getLegalPageFromLocation());
    };
    window.addEventListener("popstate", handlePopState);

    return () => {
      unsubscribeAuth();
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    firestoreNoticeShownRef.current = false;
    try {
      const result = await loginWithGoogle();
      setCurrentUser(result.user);
      setGoogleSessionEmail(result.email);
      setHasWorkspaceToken(!!result.accessToken);
      showToast(`Signed in as ${result.email}. Syncing live with Cloud Firestore.`, "success");
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Google Sign-In failed. Please try again.");
    }
  };

  const handleLogout = async () => {
    try {
      await logoutAdmin();
      setCurrentUser(null);
      setGoogleSessionEmail(null);
      setHasWorkspaceToken(false);
      setBookings([]);
      setNotes([]);
      setEmailLogs([]);
      setAuditLogs([]);
      setAuthError(null);
      firestoreNoticeShownRef.current = false;
      bookingsLoadedRef.current = false;
      mailLoadedRef.current = false;
      attachedCsvSyncedRef.current = false;
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not sign out.", "info");
    }
  };

  const handleConnectGoogleSync = async () => {
    try {
      await refreshWorkspaceAccessToken(supervisorEmail);
      setHasWorkspaceToken(true);
      showToast("Gmail & Google Calendar sync reconnected for authorized studio accounts.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not connect Google sync.", "info");
    }
  };

  // 2. Real-Time Cloud Firestore Sync on jam-junction-a1a99 (bookings, studio_notes, mail)
  useEffect(() => {
    if (!authReady || !isAuthenticated) {
      return;
    }

    testConnection();

    const bookingsPath = "bookings";
    const testIds = new Set(["b1", "b2", "b3", "b4", "b5", "b6", "b7"]);
    const testBandKeywords = [
      "paranoid sunsets",
      "symphony of echoes",
      "riya & friends",
      "velvet anthems",
      "sublime resonance",
      "late night beats",
      "jazz fusion"
    ];

    const bookingsQuery = query(collection(db, bookingsPath), limit(500));

    // One-time guarded sync for the user's attached Weekly Report CSV into Timeline & Revenue Analytics only
    const ATTACHED_CSV_PATH =
      "/assets/aistudio/THE_JAM_JUNCTION_Weekly_Report_2026-11-30_to_2026-12-06__1__a5b9f76d.csv";
    const ATTACHED_CSV_MARKER = "CSV_BATCH_a5b9f76d";

    const maybeSyncAttachedWeeklyCsv = async () => {
      if (
        attachedCsvSyncedRef.current ||
        !bookingsLoadedRef.current ||
        !mailLoadedRef.current
      ) {
        return;
      }
      attachedCsvSyncedRef.current = true;

      // Skip if this attached CSV batch has already been recorded in Firestore Timeline logs
      if (latestEmailLogsRef.current.some((log) => log.body && log.body.includes(ATTACHED_CSV_MARKER))) {
        return;
      }

      try {
        const res = await fetch(ATTACHED_CSV_PATH);
        if (!res.ok) return;
        const rawCsv = await res.text();
        const { drafts: parsedRows } = parseCsvBookingsWithMeta(rawCsv);
        if (parsedRows.length === 0) return;

        const existingBookingByKey = new Map<string, Booking>();
        for (const b of latestBookingsRef.current) {
          const key = `${b.clientName.trim().toLowerCase()}|${b.date.trim()}|${(b.timeSlot || "").trim().toLowerCase()}`;
          if (!existingBookingByKey.has(key)) {
            existingBookingByKey.set(key, b);
          }
        }

        const existingTimelineBookingIds = new Set(
          latestEmailLogsRef.current.map((l) => l.bookingId).filter((id): id is string => Boolean(id))
        );

        const recipientsStr = ALLOWED_ADMIN_EMAILS.join(", ");
        let addedRevenueCount = 0;
        let addedTimelineCount = 0;
        let totalAddedValue = 0;

        for (const item of parsedRows) {
          const key = `${item.clientName.trim().toLowerCase()}|${item.date.trim()}|${item.timeSlot.trim().toLowerCase()}`;
          const existingMatch = existingBookingByKey.get(key);

          const safeAdvance = Math.max(0, Math.round(item.advancePaid || 0));
          const safeTotal = Math.max(0, Math.round(item.totalAmount || 0));
          const safeHours = Math.max(0.25, Math.min(24, item.hours || 1));
          const safeRate = Math.max(0, Math.round(item.finalRate || 0));
          const remaining = Math.max(0, safeTotal - safeAdvance);

          let bookingId = existingMatch?.id;
          if (!bookingId) {
            const bookingPayload: Record<string, unknown> = {
              clientName: item.clientName.trim().slice(0, 150),
              date: item.date.slice(0, 30),
              timeSlot: item.timeSlot.slice(0, 60),
              type: item.type,
              defaultRate: safeRate,
              overrideRate: null,
              finalRate: safeRate,
              hours: safeHours,
              totalAmount: safeTotal,
              advancePaid: safeAdvance,
              status: item.status,
              equipment: [],
              customRequests: (item.customRequests || "").slice(0, 1000),
              reminderSent: true,
              timelineRevenueOnly: true,
              createdAt: serverTimestamp()
            };
            if (item.phoneNumber) {
              bookingPayload.phoneNumber = item.phoneNumber.slice(0, 30);
            }

            const docRef = await addDoc(collection(db, "bookings"), bookingPayload);
            bookingId = docRef.id;
            addedRevenueCount += 1;
            totalAddedValue += safeTotal;
          }

          if (bookingId && !existingTimelineBookingIds.has(bookingId)) {
            const mailSubject = `🎸 ${item.clientName} — Payment & Booking Log (${item.type}, ${item.date}, ${safeHours} hrs · ₹${safeTotal.toLocaleString()})`.slice(
              0,
              300
            );
            const mailBody = `Booking & Payment Record — JAM JUNCTION\n\nClient / Band Name: ${item.clientName}\n${
              item.phoneNumber ? `📞 Contact Phone: ${item.phoneNumber}\n` : ""
            }📅 Date: ${item.date}\n🕒 Slot: ${item.timeSlot}\n⏱️ Duration: ${safeHours} Hour${
              safeHours !== 1 ? "s" : ""
            }\n🎸 Session Type: ${item.type} Session (@ ₹${safeRate}/hr)\n🎧 Final Amount Paid: ₹${safeTotal.toLocaleString()}\n💳 Advance Paid: ₹${safeAdvance.toLocaleString()}\n💰 Remaining: ₹${remaining.toLocaleString()}${
              item.customRequests ? `\n📝 Notes: ${item.customRequests}` : ""
            }\n📌 Status: ${item.status}\n\nRecipients: ${recipientsStr}\nDestination: Timeline & Revenue Analytics Only (Excluded from Live Schedule)\nSource: Weekly Report CSV (Nov 30 – Dec 6, 2026) [${ATTACHED_CSV_MARKER}]`.slice(
              0,
              24900
            );

            const mailPayload: Record<string, unknown> = {
              to: recipientsStr.slice(0, 200),
              adminAlertTo: supervisorEmail.slice(0, 200),
              clientName: item.clientName.trim().slice(0, 150),
              subject: mailSubject,
              body: mailBody,
              bookingId: bookingId.slice(0, 128),
              hours: safeHours,
              totalAmount: safeTotal,
              status: "sent",
              createdAt: serverTimestamp()
            };
            if (item.phoneNumber) {
              mailPayload.phoneNumber = item.phoneNumber.slice(0, 30);
            }

            await addDoc(collection(db, "mail"), mailPayload).catch(() => {});
            addedTimelineCount += 1;
          }
        }

        if (addedRevenueCount > 0 || addedTimelineCount > 0) {
          recordAuditLog({
            action: "import",
            entity: "booking",
            targetName: "Weekly Report CSV (Nov 30 – Dec 6, 2026)",
            summary: `Synced ${addedRevenueCount} revenue record${addedRevenueCount !== 1 ? "s" : ""} (₹${totalAddedValue.toLocaleString()}) and ${addedTimelineCount} Timeline log${addedTimelineCount !== 1 ? "s" : ""} from attached CSV (Timeline & Revenue Only).`,
            changes: [
              "Destination: Timeline & Revenue Only",
              `Revenue Records Added: ${addedRevenueCount}`,
              `Timeline Entries Added: ${addedTimelineCount}`
            ]
          });
          showToast(
            `✓ Added ${Math.max(addedRevenueCount, addedTimelineCount)} CSV records to Timeline & Revenue Analytics.`,
            "success"
          );
        }
      } catch (err) {
        console.error("Attached CSV sync skipped:", err);
      }
    };

    const unsubscribeBookings = onSnapshot(
      bookingsQuery,
      (snapshot) => {
        const loaded: Booking[] = [];
        for (const docSnap of snapshot.docs) {
          const raw = docSnap.data() as Record<string, unknown>;
          const clientName = typeof raw.clientName === "string" ? raw.clientName : "";
          const isTest =
            testIds.has(docSnap.id) ||
            (clientName && testBandKeywords.some((kw) => clientName.toLowerCase().includes(kw)));
          if (!isTest) {
            const bookingItem: Booking = {
              ...(raw as unknown as Booking),
              id: docSnap.id,
              createdAt: normalizeTimestamp(raw.createdAt)
            };
            loaded.push(bookingItem);
          }
        }
        loaded.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        latestBookingsRef.current = loaded;
        bookingsLoadedRef.current = true;
        setBookings(loaded);
        void maybeSyncAttachedWeeklyCsv();
      },
      (error) => {
        reportFirestoreError(error, OperationType.LIST, bookingsPath, "Could not load bookings from Firestore.");
      }
    );

    const notesPath = "studio_notes";
    const notesQuery = query(collection(db, notesPath), limit(150));
    const unsubscribeNotes = onSnapshot(
      notesQuery,
      (snapshot) => {
        const loadedNotes: StudioNote[] = [];
        snapshot.forEach((docSnap) => {
          const raw = docSnap.data() as Record<string, unknown>;
          loadedNotes.push({
            ...(raw as unknown as StudioNote),
            id: docSnap.id,
            updatedAt: normalizeTimestamp(raw.updatedAt)
          });
        });
        loadedNotes.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
        setNotes(loadedNotes);
      },
      (error) => {
        reportFirestoreError(error, OperationType.LIST, notesPath, "Could not load studio notes from Firestore.");
      }
    );

    const mailPath = "mail";
    const mailQuery = query(collection(db, mailPath), limit(500));
    const unsubscribeMail = onSnapshot(
      mailQuery,
      (snapshot) => {
        const loadedLogs: EmailLog[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, unknown>;
          const clientName = typeof data.clientName === "string" ? data.clientName : undefined;
          const subject = typeof data.subject === "string" ? data.subject : "JAM JUNCTION Notification";
          const isTest =
            docSnap.id.startsWith("e_init_") ||
            (clientName && testBandKeywords.some((kw) => clientName.toLowerCase().includes(kw))) ||
            testBandKeywords.some((kw) => subject.toLowerCase().includes(kw));

          if (!isTest) {
            loadedLogs.push({
              id: docSnap.id,
              recipient: typeof data.to === "string" ? data.to : supervisorEmail,
              clientName,
              phoneNumber: typeof data.phoneNumber === "string" ? data.phoneNumber : undefined,
              subject,
              body: typeof data.body === "string" ? data.body : "",
              type:
                subject.includes("Analytics") || subject.includes("Statement") || subject.includes("Revenue")
                  ? "report"
                  : subject.includes("Reminder") || subject.includes("Alert")
                  ? "reminder"
                  : "confirmation",
              timestamp: normalizeTimestamp(data.createdAt),
              status: data.status === "failed" ? "failed" : "sent",
              bookingId: typeof data.bookingId === "string" ? data.bookingId : undefined,
              hours: typeof data.hours === "number" ? data.hours : undefined,
              totalAmount: typeof data.totalAmount === "number" ? data.totalAmount : undefined
            });
          }
        });

        loadedLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        latestEmailLogsRef.current = loadedLogs;
        mailLoadedRef.current = true;
        setEmailLogs(loadedLogs);
        void maybeSyncAttachedWeeklyCsv();
      },
      (error) => {
        reportFirestoreError(error, OperationType.LIST, mailPath, "Could not load timeline logs from Firestore.");
      }
    );

    const auditPath = "audit_logs";
    const auditQuery = query(collection(db, auditPath), limit(500));
    const validActions = new Set<AuditAction>([
      "create",
      "update",
      "status",
      "delete",
      "import",
      "clear",
      "email"
    ]);
    const validEntities = new Set<AuditEntity>(["booking", "timeline", "note", "report"]);
    const unsubscribeAudit = onSnapshot(
      auditQuery,
      (snapshot) => {
        const loadedAudit: AuditLog[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, unknown>;
          const rawAction = typeof data.action === "string" ? (data.action as AuditAction) : "update";
          const rawEntity = typeof data.entity === "string" ? (data.entity as AuditEntity) : "booking";
          const changesList = Array.isArray(data.changes)
            ? data.changes.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
            : undefined;

          loadedAudit.push({
            id: docSnap.id,
            actorEmail: typeof data.actorEmail === "string" ? data.actorEmail : ADMIN_EMAIL,
            actorName: typeof data.actorName === "string" ? data.actorName : undefined,
            action: validActions.has(rawAction) ? rawAction : "update",
            entity: validEntities.has(rawEntity) ? rawEntity : "booking",
            entityId: typeof data.entityId === "string" ? data.entityId : undefined,
            targetName: typeof data.targetName === "string" ? data.targetName : "Studio Record",
            summary: typeof data.summary === "string" ? data.summary : "",
            changes: changesList && changesList.length > 0 ? changesList : undefined,
            timestamp: normalizeTimestamp(data.createdAt)
          });
        });

        loadedAudit.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        setAuditLogs(loadedAudit);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, auditPath);
      }
    );

    return () => {
      unsubscribeBookings();
      unsubscribeNotes();
      unsubscribeMail();
      unsubscribeAudit();
    };
  }, [authReady, isAuthenticated, supervisorEmail]);

  // Save Booking to Cloud Firestore via addDoc + Dispatch via Real Gmail API & Google Calendar API
  const handleAddBooking = async (newBooking: Booking, syncOptions: BookingSyncOptions) => {
    const bookingsPath = "bookings";
    const mailPath = "mail";
    try {
      let dispatchErrors: string[] = [];
      if ((syncOptions.sendGmail || syncOptions.addCalendar) && !getCachedWorkspaceToken()) {
        try {
          await refreshWorkspaceAccessToken(supervisorEmail);
          setHasWorkspaceToken(true);
        } catch (err: unknown) {
          dispatchErrors.push(err instanceof Error ? err.message : "Google sync authorization cancelled or failed.");
        }
      }

      const safeAdvancePaid = Math.max(0, newBooking.advancePaid || 0);
      const remainingToCollect = Math.max(0, newBooking.totalAmount - safeAdvancePaid);

      const bookingPayload: Record<string, unknown> = {
        clientName: newBooking.clientName.slice(0, 150),
        date: newBooking.date.slice(0, 30),
        timeSlot: newBooking.timeSlot.slice(0, 60),
        type: newBooking.type,
        defaultRate: newBooking.defaultRate,
        overrideRate: newBooking.overrideRate,
        finalRate: newBooking.finalRate,
        hours: newBooking.hours,
        totalAmount: newBooking.totalAmount,
        advancePaid: safeAdvancePaid,
        status: newBooking.status,
        equipment: (newBooking.equipment || []).slice(0, 25),
        customRequests: (newBooking.customRequests || "").slice(0, 1000),
        reminderSent: newBooking.reminderSent,
        createdAt: serverTimestamp()
      };
      if (newBooking.phoneNumber) {
        bookingPayload.phoneNumber = newBooking.phoneNumber.slice(0, 30);
      }

      const docRef = await addDoc(collection(db, bookingsPath), bookingPayload);
      const savedBooking: Booking = {
        ...newBooking,
        id: docRef.id,
        advancePaid: safeAdvancePaid
      };

      let gmailSent = false;
      let calendarCreated = false;

      if ((syncOptions.sendGmail || syncOptions.addCalendar) && getCachedWorkspaceToken()) {
        try {
          const result = await dispatchBookingToAdmins(savedBooking, syncOptions);
          gmailSent = result.gmailSent;
          calendarCreated = result.calendarCreated;
          dispatchErrors = [...dispatchErrors, ...result.errors];
          setHasWorkspaceToken(!!getCachedWorkspaceToken());
        } catch (err: unknown) {
          dispatchErrors.push(err instanceof Error ? err.message : "Google sync authorization failed.");
        }
      }

      const recipientsStr = ALLOWED_ADMIN_EMAILS.join(", ");
      const syncStatusNotes = [
        gmailSent ? "Gmail Sent: Yes" : syncOptions.sendGmail ? "Gmail Sent: Failed" : "Gmail Sent: Skipped",
        calendarCreated ? "Google Calendar Event: Added" : syncOptions.addCalendar ? "Google Calendar Event: Failed" : "Google Calendar Event: Skipped",
        ...(dispatchErrors.length > 0 ? [`Details: ${dispatchErrors.join(" | ")}`] : [])
      ].join("\n");

      const emailPayload: Record<string, unknown> = {
        to: recipientsStr.slice(0, 200),
        adminAlertTo: supervisorEmail.slice(0, 200),
        clientName: savedBooking.clientName.slice(0, 150),
        subject: `🎸 ${savedBooking.clientName} — Booking Confirmed (${savedBooking.type}, ${savedBooking.timeSlot}, ${savedBooking.hours} hrs @ ₹${savedBooking.finalRate}/hr)`.slice(0, 300),
        body: `Booking Confirmed — JAM JUNCTION\n\nClient / Band Name: ${savedBooking.clientName}\n${savedBooking.phoneNumber ? `📞 Contact Phone: ${savedBooking.phoneNumber}\n` : ""}📅 Date: ${savedBooking.date}\n🕒 Slot: ${savedBooking.timeSlot}\n⏱️ Duration: ${savedBooking.hours} Hour${savedBooking.hours !== 1 ? "s" : ""}\n🎸 Session Type: ${savedBooking.type} Session (@ ₹${savedBooking.finalRate}/hr)\n🎧 Total Bill: ₹${savedBooking.totalAmount.toLocaleString()}\n💳 Advance Paid: ₹${safeAdvancePaid.toLocaleString()}\n💰 Remaining to Collect: ₹${remainingToCollect.toLocaleString()}\n\nRecipients: ${recipientsStr}\n${syncStatusNotes}`.slice(0, 24900),
        bookingId: docRef.id.slice(0, 128),
        hours: savedBooking.hours,
        totalAmount: savedBooking.totalAmount,
        status: dispatchErrors.length > 0 && !gmailSent && !calendarCreated ? "failed" : "sent",
        createdAt: serverTimestamp()
      };
      if (savedBooking.phoneNumber) {
        emailPayload.phoneNumber = savedBooking.phoneNumber.slice(0, 30);
      }

      await addDoc(collection(db, mailPath), emailPayload);

      recordAuditLog({
        action: "create",
        entity: "booking",
        entityId: docRef.id,
        targetName: savedBooking.clientName,
        summary: `Booked ${savedBooking.type} session on ${savedBooking.date} (${savedBooking.timeSlot}, ${savedBooking.hours}h) — ₹${savedBooking.totalAmount.toLocaleString()} (Advance ₹${safeAdvancePaid.toLocaleString()}).`,
        changes: [
          `Session: ${savedBooking.date} · ${savedBooking.timeSlot} (${savedBooking.hours}h)`,
          `Final Amount: ₹${savedBooking.totalAmount.toLocaleString()} (@ ₹${savedBooking.finalRate}/hr)`,
          ...(safeAdvancePaid > 0 ? [`Advance Paid: ₹${safeAdvancePaid.toLocaleString()}`] : []),
          ...(gmailSent ? ["Gmail confirmation sent"] : []),
          ...(calendarCreated ? ["Google Calendar event created"] : [])
        ]
      });

      if (gmailSent && calendarCreated) {
        showToast(`✓ Booking saved to Firestore, emailed via Gmail & added to Google Calendar!`, "success");
      } else if (gmailSent || calendarCreated) {
        const channel = gmailSent ? "Gmail" : "Google Calendar";
        showToast(
          `✓ Booking saved to Firestore & synced via ${channel}${dispatchErrors.length ? ` (${dispatchErrors[0]})` : "."}`,
          "success"
        );
      } else if (dispatchErrors.length > 0) {
        showToast(`✓ Booking saved to Firestore. Google sync note: ${dispatchErrors[0]}`, "info");
      } else {
        showToast(`✓ Booking for "${savedBooking.clientName}" saved to Firestore!`, "success");
      }
    } catch (err) {
      reportFirestoreError(err, OperationType.CREATE, bookingsPath, "Failed to save booking to Cloud Firestore.");
    }
  };

  // Bulk import bookings & Excel payment sheets into Cloud Firestore (supports Timeline & Revenue Only mode)
  const handleBulkImportBookings = async (
    drafts: ImportBookingDraft[],
    options: {
      timelineRevenueOnly: boolean;
      createCalendarForUpcoming: boolean;
      sourceLabel?: string;
    },
    onProgress: (progress: BulkImportProgress) => void
  ): Promise<BulkImportResult> => {
    const todayISO = getLocalTodayISO();
    const recipientsStr = ALLOWED_ADMIN_EMAILS.join(", ");
    const calendarSkippedOrFailed: string[] = [];
    const timelineRevenueOnly = Boolean(options.timelineRevenueOnly);

    let savedBookings = 0;
    let savedTimelineLogs = 0;
    let calendarEventsCreated = 0;

    const hasUpcomingToSync =
      !timelineRevenueOnly &&
      options.createCalendarForUpcoming &&
      drafts.some((d) => d.date >= todayISO && d.status !== "Cancelled" && d.status !== "Completed");

    let workspaceToken = getCachedWorkspaceToken();
    if (hasUpcomingToSync && !workspaceToken) {
      try {
        workspaceToken = await refreshWorkspaceAccessToken(supervisorEmail);
        setHasWorkspaceToken(true);
      } catch (err: unknown) {
        calendarSkippedOrFailed.push(
          err instanceof Error
            ? err.message
            : "Google Calendar permission was not granted; bookings were still saved to Firestore."
        );
      }
    }

    for (let i = 0; i < drafts.length; i++) {
      const item = drafts[i];
      onProgress({
        completed: i,
        total: drafts.length,
        currentClient: item.clientName
      });

      const safeAdvance = Math.max(0, Math.round(item.advancePaid || 0));
      const safeTotal = Math.max(0, Math.round(item.totalAmount || 0));
      const safeHours = Math.max(0.25, Math.min(24, item.hours || 1));
      const safeRate = Math.max(0, Math.round(item.finalRate || 0));
      const remaining = Math.max(0, safeTotal - safeAdvance);

      const bookingPayload: Record<string, unknown> = {
        clientName: item.clientName.trim().slice(0, 150),
        date: item.date.slice(0, 30),
        timeSlot: item.timeSlot.slice(0, 60),
        type: item.type,
        defaultRate: safeRate,
        overrideRate: null,
        finalRate: safeRate,
        hours: safeHours,
        totalAmount: safeTotal,
        advancePaid: safeAdvance,
        status: item.status,
        equipment: [],
        customRequests: (item.customRequests || "").slice(0, 1000),
        reminderSent: true,
        timelineRevenueOnly,
        createdAt: serverTimestamp()
      };
      if (item.phoneNumber) {
        bookingPayload.phoneNumber = item.phoneNumber.slice(0, 30);
      }

      const docRef = await addDoc(collection(db, "bookings"), bookingPayload);
      savedBookings += 1;

      const savedBooking: Booking = {
        id: docRef.id,
        clientName: item.clientName.trim().slice(0, 150),
        ...(item.phoneNumber ? { phoneNumber: item.phoneNumber.slice(0, 30) } : {}),
        date: item.date.slice(0, 30),
        timeSlot: item.timeSlot.slice(0, 60),
        type: item.type,
        defaultRate: safeRate,
        overrideRate: null,
        finalRate: safeRate,
        hours: safeHours,
        totalAmount: safeTotal,
        advancePaid: safeAdvance,
        status: item.status,
        equipment: [],
        customRequests: (item.customRequests || "").slice(0, 1000),
        reminderSent: true,
        timelineRevenueOnly,
        createdAt: new Date().toISOString()
      };

      const isUpcomingEligible =
        !timelineRevenueOnly &&
        options.createCalendarForUpcoming &&
        item.date >= todayISO &&
        item.status !== "Cancelled" &&
        item.status !== "Completed";

      let calendarCreatedForRow = false;
      if (isUpcomingEligible && workspaceToken) {
        try {
          await createBookingCalendarEvent(savedBooking, workspaceToken);
          calendarEventsCreated += 1;
          calendarCreatedForRow = true;
        } catch (err: unknown) {
          calendarSkippedOrFailed.push(
            `${item.clientName} (${item.date}): ${err instanceof Error ? err.message : "Calendar creation failed."}`
          );
          setHasWorkspaceToken(!!getCachedWorkspaceToken());
        }
      }

      const mailSubject = (
        item.originalSubject ||
        `🎸 ${savedBooking.clientName} — ${timelineRevenueOnly ? "Payment & Booking Log" : "Booking Confirmed"} (${
          savedBooking.type
        }, ${savedBooking.date}, ${savedBooking.hours} hrs · ₹${savedBooking.totalAmount.toLocaleString()})`
      ).slice(0, 300);

      const syncSummary = timelineRevenueOnly
        ? "Destination: Timeline & Revenue Analytics Only (Excluded from Live Schedule)\nGmail Sent: Skipped (Sheet Import)\nGoogle Calendar Event: Skipped"
        : [
            "Gmail Sent: Skipped (Bulk Import)",
            calendarCreatedForRow
              ? "Google Calendar Event: Added"
              : item.calendarAlreadyAdded
              ? "Google Calendar Event: Previously Added"
              : "Google Calendar Event: Skipped"
          ].join("\n");

      const mailBody = (
        item.originalBody
          ? `${item.originalBody}\n\nImported via ${options.sourceLabel || "Data Importer"}${
              timelineRevenueOnly ? " (Timeline & Revenue Only)" : ""
            }`
          : `${
              timelineRevenueOnly ? "Booking & Payment Record" : "Booking Confirmed"
            } — JAM JUNCTION\n\nClient / Band Name: ${savedBooking.clientName}\n${
              savedBooking.phoneNumber ? `📞 Contact Phone: ${savedBooking.phoneNumber}\n` : ""
            }📅 Date: ${savedBooking.date}\n🕒 Slot: ${savedBooking.timeSlot}\n⏱️ Duration: ${
              savedBooking.hours
            } Hour${savedBooking.hours !== 1 ? "s" : ""}\n🎸 Session Type: ${
              savedBooking.type
            } Session (@ ₹${savedBooking.finalRate}/hr)\n🎧 Final Amount Paid: ₹${savedBooking.totalAmount.toLocaleString()}\n💳 Advance Paid: ₹${safeAdvance.toLocaleString()}\n💰 Remaining: ₹${remaining.toLocaleString()}${
              savedBooking.customRequests ? `\n📝 Notes / Payment Mode: ${savedBooking.customRequests}` : ""
            }\n📌 Status: ${savedBooking.status}\n\nRecipients: ${recipientsStr}\n${syncSummary}\nSource: ${
              options.sourceLabel || "Imported Sheet"
            }`
      ).slice(0, 24900);

      const mailPayload: Record<string, unknown> = {
        to: recipientsStr.slice(0, 200),
        adminAlertTo: supervisorEmail.slice(0, 200),
        clientName: savedBooking.clientName,
        subject: mailSubject,
        body: mailBody,
        bookingId: docRef.id.slice(0, 128),
        hours: savedBooking.hours,
        totalAmount: savedBooking.totalAmount,
        status: "sent",
        createdAt: serverTimestamp()
      };
      if (savedBooking.phoneNumber) {
        mailPayload.phoneNumber = savedBooking.phoneNumber;
      }

      try {
        await addDoc(collection(db, "mail"), mailPayload);
        savedTimelineLogs += 1;
      } catch {
        // Non-blocking timeline log write
      }

      onProgress({
        completed: i + 1,
        total: drafts.length,
        currentClient: item.clientName
      });
    }

    const totalImportedValue = drafts.reduce((sum, item) => sum + Math.max(0, Math.round(item.totalAmount || 0)), 0);
    recordAuditLog({
      action: "import",
      entity: "booking",
      targetName: options.sourceLabel || "Excel / Bulk Import",
      summary: timelineRevenueOnly
        ? `Imported ${savedBookings} record${savedBookings !== 1 ? "s" : ""} (total ₹${totalImportedValue.toLocaleString()}) into Timeline & Revenue Analytics only (excluded from Live Schedule).`
        : `Imported ${savedBookings} booking${savedBookings !== 1 ? "s" : ""} (total ₹${totalImportedValue.toLocaleString()}) into Firestore${
            calendarEventsCreated > 0 ? ` and added ${calendarEventsCreated} to Google Calendar` : ""
          }.`,
      changes: [
        `Destination: ${timelineRevenueOnly ? "Timeline & Revenue Only" : "Schedule + Timeline + Revenue"}`,
        `Records Saved: ${savedBookings}`,
        `Timeline Entries Logged: ${savedTimelineLogs}`,
        ...(calendarEventsCreated > 0 ? [`Google Calendar Events Created: ${calendarEventsCreated}`] : [])
      ]
    });

    showToast(
      timelineRevenueOnly
        ? `✓ Added ${savedBookings} record${savedBookings !== 1 ? "s" : ""} to Timeline & Revenue Analytics (excluded from Live Schedule).`
        : `✓ Imported ${savedBookings} booking${savedBookings !== 1 ? "s" : ""} to Cloud Firestore${
            calendarEventsCreated > 0 ? ` & added ${calendarEventsCreated} to Google Calendar` : ""
          }.`,
      "success"
    );

    return {
      savedBookings,
      savedTimelineLogs,
      calendarEventsCreated,
      calendarSkippedOrFailed,
      timelineRevenueOnly
    };
  };

  const handleUpdateBookingStatus = async (id: string, newStatus: BookingStatus, updates?: Partial<Booking>) => {
    const bookingsPath = "bookings";
    try {
      const existing = bookings.find((b) => b.id === id);
      const updateData: Record<string, unknown> = { status: newStatus, ...(updates || {}) };

      if (newStatus === "Live Now" && !existing?.startedAt) {
        updateData.startedAt = new Date().toISOString();
      }

      await updateDoc(doc(db, bookingsPath, id), updateData);

      const statusChanges: string[] = [];
      if (existing && existing.status !== newStatus) {
        statusChanges.push(`Status: ${existing.status} → ${newStatus}`);
      } else if (!existing) {
        statusChanges.push(`Status: ${newStatus}`);
      }
      if (typeof updates?.hours === "number" && existing && updates.hours !== existing.hours) {
        statusChanges.push(`Duration: ${existing.hours}h → ${updates.hours}h`);
      }
      if (typeof updates?.totalAmount === "number" && existing && updates.totalAmount !== existing.totalAmount) {
        statusChanges.push(
          `Final Amount: ₹${existing.totalAmount.toLocaleString()} → ₹${updates.totalAmount.toLocaleString()}`
        );
      }

      recordAuditLog({
        action: "status",
        entity: "booking",
        entityId: id,
        targetName: existing?.clientName || "Studio Session",
        summary:
          existing && existing.status !== newStatus
            ? `Changed status from ${existing.status} to ${newStatus}${existing.date ? ` (${existing.date}, ${existing.timeSlot})` : ""}.`
            : `Updated live session controls for ${existing?.clientName || "session"} (${newStatus}).`,
        changes: statusChanges
      });

      showToast(`Status updated: ${newStatus} for ${existing?.clientName || "session"}.`, "info");
    } catch (err) {
      reportFirestoreError(err, OperationType.UPDATE, bookingsPath, "Could not update booking status in Firestore.");
    }
  };

  const handleUpdateBooking = async (id: string, updates: Partial<Booking>) => {
    const bookingsPath = "bookings";
    try {
      const existing = bookings.find((b) => b.id === id);
      const cleanUpdates: Record<string, unknown> = {};

      if (updates.clientName !== undefined) cleanUpdates.clientName = updates.clientName.trim().slice(0, 150);
      if (updates.phoneNumber !== undefined) cleanUpdates.phoneNumber = updates.phoneNumber.trim().slice(0, 30);
      if (updates.date !== undefined) cleanUpdates.date = updates.date.slice(0, 30);
      if (updates.timeSlot !== undefined) cleanUpdates.timeSlot = updates.timeSlot.slice(0, 60);
      if (updates.type !== undefined) cleanUpdates.type = updates.type;
      if (updates.defaultRate !== undefined) cleanUpdates.defaultRate = Math.max(0, updates.defaultRate);
      if (updates.overrideRate !== undefined) {
        cleanUpdates.overrideRate = updates.overrideRate === null ? null : Math.max(0, updates.overrideRate);
      }
      if (updates.finalRate !== undefined) cleanUpdates.finalRate = Math.max(0, updates.finalRate);
      if (updates.hours !== undefined) cleanUpdates.hours = Math.max(0.25, Math.min(24, updates.hours));
      if (updates.totalAmount !== undefined) cleanUpdates.totalAmount = Math.max(0, Math.round(updates.totalAmount));
      if (updates.advancePaid !== undefined) cleanUpdates.advancePaid = Math.max(0, Math.round(updates.advancePaid));
      if (updates.status !== undefined) cleanUpdates.status = updates.status;
      if (updates.customRequests !== undefined) cleanUpdates.customRequests = updates.customRequests.slice(0, 1000);
      if (updates.startedAt !== undefined) cleanUpdates.startedAt = updates.startedAt.slice(0, 50);

      if (cleanUpdates.status === "Live Now" && !existing?.startedAt && !cleanUpdates.startedAt) {
        cleanUpdates.startedAt = new Date().toISOString();
      }

      if (Object.keys(cleanUpdates).length > 0) {
        await updateDoc(doc(db, bookingsPath, id), cleanUpdates);
      }

      const mergedBooking: Booking | null = existing
        ? ({ ...existing, ...cleanUpdates } as Booking)
        : null;

      // Keep linked Timeline confirmation logs in sync with edited booking details
      if (mergedBooking) {
        const linkedLogs = emailLogs.filter(
          (l) => l.bookingId === id && l.type === "confirmation"
        );
        if (linkedLogs.length > 0) {
          const advAmt = Math.max(0, mergedBooking.advancePaid || 0);
          const remAmt = Math.max(0, mergedBooking.totalAmount - advAmt);
          const updatedSubject = `🎸 ${mergedBooking.clientName} — Booking Confirmed (${mergedBooking.type}, ${mergedBooking.timeSlot}, ${mergedBooking.hours} hrs @ ₹${mergedBooking.finalRate}/hr)`.slice(
            0,
            300
          );
          const recipientsStr = ALLOWED_ADMIN_EMAILS.join(", ");
          const updatedBody = `Booking Updated — JAM JUNCTION\n\nClient / Band Name: ${mergedBooking.clientName}\n${
            mergedBooking.phoneNumber ? `📞 Contact Phone: ${mergedBooking.phoneNumber}\n` : ""
          }📅 Date: ${mergedBooking.date}\n🕒 Slot: ${mergedBooking.timeSlot}\n⏱️ Duration: ${
            mergedBooking.hours
          } Hour${mergedBooking.hours !== 1 ? "s" : ""}\n🎸 Session Type: ${
            mergedBooking.type
          } Session (@ ₹${mergedBooking.finalRate}/hr)\n🎧 Total Bill: ₹${mergedBooking.totalAmount.toLocaleString()}\n💳 Advance Paid: ₹${advAmt.toLocaleString()}\n💰 Remaining to Collect: ₹${remAmt.toLocaleString()}${
            mergedBooking.customRequests ? `\n📝 Notes: ${mergedBooking.customRequests}` : ""
          }\n📌 Status: ${mergedBooking.status}\n\nRecipients: ${recipientsStr}`.slice(0, 24900);

          for (const linked of linkedLogs) {
            const mailUpdate: Record<string, unknown> = {
              clientName: mergedBooking.clientName.slice(0, 150),
              phoneNumber: (mergedBooking.phoneNumber || "").slice(0, 30),
              hours: mergedBooking.hours,
              totalAmount: mergedBooking.totalAmount,
              subject: updatedSubject,
              body: updatedBody
            };
            await updateDoc(doc(db, "mail", linked.id), mailUpdate).catch(() => {});
          }
        }
      }

      if (mergedBooking && existing) {
        const diffChanges: string[] = [];
        if (cleanUpdates.clientName !== undefined && mergedBooking.clientName !== existing.clientName) {
          diffChanges.push(`Client: ${existing.clientName} → ${mergedBooking.clientName}`);
        }
        if (cleanUpdates.phoneNumber !== undefined && (mergedBooking.phoneNumber || "") !== (existing.phoneNumber || "")) {
          diffChanges.push(`Phone: ${existing.phoneNumber || "None"} → ${mergedBooking.phoneNumber || "None"}`);
        }
        if (cleanUpdates.date !== undefined && mergedBooking.date !== existing.date) {
          diffChanges.push(`Date: ${existing.date} → ${mergedBooking.date}`);
        }
        if (cleanUpdates.timeSlot !== undefined && mergedBooking.timeSlot !== existing.timeSlot) {
          diffChanges.push(`Time Slot: ${existing.timeSlot} → ${mergedBooking.timeSlot}`);
        }
        if (cleanUpdates.type !== undefined && mergedBooking.type !== existing.type) {
          diffChanges.push(`Session Type: ${existing.type} → ${mergedBooking.type}`);
        }
        if (cleanUpdates.hours !== undefined && mergedBooking.hours !== existing.hours) {
          diffChanges.push(`Duration: ${existing.hours}h → ${mergedBooking.hours}h`);
        }
        if (cleanUpdates.finalRate !== undefined && mergedBooking.finalRate !== existing.finalRate) {
          diffChanges.push(`Hourly Rate: ₹${existing.finalRate}/hr → ₹${mergedBooking.finalRate}/hr`);
        }
        if (cleanUpdates.totalAmount !== undefined && mergedBooking.totalAmount !== existing.totalAmount) {
          diffChanges.push(
            `Final Amount: ₹${existing.totalAmount.toLocaleString()} → ₹${mergedBooking.totalAmount.toLocaleString()}`
          );
        }
        if (
          cleanUpdates.advancePaid !== undefined &&
          (mergedBooking.advancePaid || 0) !== (existing.advancePaid || 0)
        ) {
          diffChanges.push(
            `Advance Paid: ₹${(existing.advancePaid || 0).toLocaleString()} → ₹${(mergedBooking.advancePaid || 0).toLocaleString()}`
          );
        }
        if (cleanUpdates.status !== undefined && mergedBooking.status !== existing.status) {
          diffChanges.push(`Status: ${existing.status} → ${mergedBooking.status}`);
        }
        if (
          cleanUpdates.customRequests !== undefined &&
          (mergedBooking.customRequests || "") !== (existing.customRequests || "")
        ) {
          diffChanges.push("Updated booking notes / requests");
        }

        if (diffChanges.length > 0) {
          recordAuditLog({
            action: "update",
            entity: "booking",
            entityId: id,
            targetName: mergedBooking.clientName,
            summary:
              diffChanges.length === 1
                ? `${diffChanges[0]} (${mergedBooking.date}, ${mergedBooking.timeSlot}).`
                : `Updated ${diffChanges.length} booking details for ${mergedBooking.clientName} (${mergedBooking.date}, ${mergedBooking.timeSlot}).`,
            changes: diffChanges
          });
        }
      }

      showToast(
        `✓ Updated booking details for ${mergedBooking?.clientName || "session"}.`,
        "success"
      );
    } catch (err) {
      reportFirestoreError(err, OperationType.UPDATE, bookingsPath, "Could not update booking in Firestore.");
    }
  };

  const handleDeleteBooking = async (id: string) => {
    const bookingsPath = "bookings";
    try {
      const existing = bookings.find((b) => b.id === id);
      await deleteDoc(doc(db, bookingsPath, id));
      recordAuditLog({
        action: "delete",
        entity: "booking",
        entityId: id,
        targetName: existing?.clientName || "Booking",
        summary: existing
          ? `Deleted ${existing.type} booking on ${existing.date} (${existing.timeSlot}) — ₹${existing.totalAmount.toLocaleString()}.`
          : "Deleted booking from Live Schedule."
      });
      showToast("Booking permanently removed from Firestore.", "info");
    } catch (err) {
      reportFirestoreError(err, OperationType.DELETE, bookingsPath, "Could not delete booking from Firestore.");
    }
  };

  const handleClearAllBookings = async () => {
    const bookingsPath = "bookings";
    try {
      const scheduledOnly = bookings.filter((b) => !b.timelineRevenueOnly);
      const totalCount = scheduledOnly.length;
      for (const b of scheduledOnly) {
        await deleteDoc(doc(db, bookingsPath, b.id));
      }
      recordAuditLog({
        action: "clear",
        entity: "booking",
        targetName: "All Scheduled Bookings",
        summary: `Cleared ${totalCount} scheduled booking${totalCount !== 1 ? "s" : ""} from Live Schedule in Cloud Firestore.`
      });
      showToast("All scheduled sessions cleared from Firestore.", "info");
    } catch (err) {
      reportFirestoreError(err, OperationType.DELETE, bookingsPath, "Could not clear all bookings in Firestore.");
    }
  };

  const handleClearAllLogs = async () => {
    const mailPath = "mail";
    try {
      const totalCount = emailLogs.length;
      for (const l of emailLogs) {
        await deleteDoc(doc(db, mailPath, l.id));
      }
      recordAuditLog({
        action: "clear",
        entity: "timeline",
        targetName: "All Timeline Logs",
        summary: `Cleared ${totalCount} timeline log${totalCount !== 1 ? "s" : ""} from Cloud Firestore.`
      });
      showToast("All timeline logs cleared from Firestore.", "info");
    } catch (err) {
      reportFirestoreError(err, OperationType.DELETE, mailPath, "Could not clear timeline logs in Firestore.");
    }
  };

  const handleDeleteTimelineEntry = async (
    logId: string,
    linkedBookingId?: string,
    clientLabel?: string
  ) => {
    try {
      const existingLog = emailLogs.find((l) => l.id === logId);
      const existingBooking = linkedBookingId ? bookings.find((b) => b.id === linkedBookingId) : undefined;

      await deleteDoc(doc(db, "mail", logId));
      if (linkedBookingId) {
        await deleteDoc(doc(db, "bookings", linkedBookingId));
        recordAuditLog({
          action: "delete",
          entity: "booking",
          entityId: linkedBookingId,
          targetName: clientLabel || existingBooking?.clientName || existingLog?.clientName || "Booking",
          summary: existingBooking
            ? `Deleted booking and timeline log for ${existingBooking.clientName} (${existingBooking.date}, ${existingBooking.timeSlot}, ₹${existingBooking.totalAmount.toLocaleString()}).`
            : `Deleted booking and timeline log for ${clientLabel || "session"} from Timeline.`
        });
        showToast(
          `Removed booking and timeline log for ${clientLabel || "session"} from Firestore.`,
          "info"
        );
      } else {
        recordAuditLog({
          action: "delete",
          entity: "timeline",
          entityId: logId,
          targetName: clientLabel || existingLog?.clientName || existingLog?.subject || "Timeline Entry",
          summary: `Deleted timeline entry${existingLog?.subject ? `: ${existingLog.subject}` : ""}.`
        });
        showToast(
          `Timeline entry${clientLabel ? ` for ${clientLabel}` : ""} removed from Firestore.`,
          "info"
        );
      }
    } catch (err) {
      reportFirestoreError(
        err,
        OperationType.DELETE,
        linkedBookingId ? "bookings" : "mail",
        "Could not delete booking from Firestore."
      );
    }
  };

  const handleAddNote = async (newNote: StudioNote) => {
    const notesPath = "studio_notes";
    try {
      const notePayload: Record<string, unknown> = {
        title: newNote.title.slice(0, 200),
        content: newNote.content.slice(0, 5000),
        category: newNote.category,
        updatedAt: serverTimestamp()
      };
      const docRef = await addDoc(collection(db, notesPath), notePayload);
      recordAuditLog({
        action: "create",
        entity: "note",
        entityId: docRef.id,
        targetName: newNote.title,
        summary: `Added ${newNote.category} memo to Studio Scratchpad.`
      });
      showToast("✓ Scratchpad memo saved to Firestore.", "success");
    } catch (err) {
      reportFirestoreError(err, OperationType.CREATE, notesPath, "Could not save memo to Firestore.");
    }
  };

  const handleDeleteNote = async (id: string) => {
    const notesPath = "studio_notes";
    try {
      const existing = notes.find((n) => n.id === id);
      await deleteDoc(doc(db, notesPath, id));
      recordAuditLog({
        action: "delete",
        entity: "note",
        entityId: id,
        targetName: existing?.title || "Studio Memo",
        summary: `Deleted ${existing?.category || "studio"} memo from Studio Scratchpad.`
      });
      showToast("Memo removed from Firestore.", "info");
    } catch (err) {
      reportFirestoreError(err, OperationType.DELETE, notesPath, "Could not delete memo from Firestore.");
    }
  };

  const handleUpdateNote = async (updatedNote: StudioNote) => {
    const notesPath = "studio_notes";
    try {
      const existing = notes.find((n) => n.id === updatedNote.id);
      await updateDoc(doc(db, notesPath, updatedNote.id), {
        title: updatedNote.title.slice(0, 200),
        content: updatedNote.content.slice(0, 5000),
        category: updatedNote.category,
        updatedAt: serverTimestamp()
      });

      const noteChanges: string[] = [];
      if (existing) {
        if (existing.title !== updatedNote.title) {
          noteChanges.push(`Title: ${existing.title} → ${updatedNote.title}`);
        }
        if (existing.category !== updatedNote.category) {
          noteChanges.push(`Category: ${existing.category} → ${updatedNote.category}`);
        }
        if (existing.content !== updatedNote.content) {
          noteChanges.push("Updated memo content");
        }
      }
      recordAuditLog({
        action: "update",
        entity: "note",
        entityId: updatedNote.id,
        targetName: updatedNote.title,
        summary: `Edited ${updatedNote.category} memo in Studio Scratchpad.`,
        changes: noteChanges
      });
      showToast("Memo updated in Firestore.", "info");
    } catch (err) {
      reportFirestoreError(err, OperationType.UPDATE, notesPath, "Could not update memo in Firestore.");
    }
  };

  const handleSendEmailLog = async (log: EmailLog) => {
    const mailPath = "mail";
    try {
      const payload: Record<string, unknown> = {
        to: log.recipient.slice(0, 200),
        subject: log.subject.slice(0, 300),
        body: log.body.slice(0, 24900),
        status: log.status,
        createdAt: serverTimestamp()
      };
      if (log.clientName) payload.clientName = log.clientName.slice(0, 150);
      if (log.phoneNumber) payload.phoneNumber = log.phoneNumber.slice(0, 30);
      if (log.bookingId) payload.bookingId = log.bookingId.slice(0, 128);
      if (typeof log.hours === "number") payload.hours = log.hours;
      if (typeof log.totalAmount === "number") payload.totalAmount = log.totalAmount;

      const docRef = await addDoc(collection(db, mailPath), payload);
      recordAuditLog({
        action: "email",
        entity: log.type === "report" ? "report" : "timeline",
        entityId: docRef.id,
        targetName: log.clientName || log.subject,
        summary: `Dispatched ${log.type} email (${log.status}) to ${log.recipient}: ${log.subject}.`
      });
      showToast(`📬 Timeline entry logged for ${log.clientName || log.recipient}`, "success");
    } catch (err) {
      reportFirestoreError(err, OperationType.CREATE, mailPath, "Could not save timeline log to Firestore.");
    }
  };

  // Public Privacy Policy & Terms of Service pages (accessible without login)
  if (legalPage) {
    return (
      <LegalPage
        type={legalPage}
        onBack={() => navigateLegal(null)}
        onSwitchType={(next) => navigateLegal(next)}
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleDarkMode}
      />
    );
  }

  // Wait for initial Firebase Auth state check
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center relative overflow-hidden">
        <InteractiveBackground isDark={isDarkMode} />
        <div className="relative z-10 flex flex-col items-center gap-3">
          <div className="h-8 w-8 border-2 border-teal-600 dark:border-teal-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-mono uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Loading JAM JUNCTION...
          </span>
        </div>
      </div>
    );
  }

  // Gate dashboard behind Google Auth LoginPage for authorized studio accounts
  if (!isAuthenticated) {
    return (
      <LoginPage
        onGoogleLogin={handleGoogleLogin}
        authError={authError}
        onNavigateLegal={(target) => navigateLegal(target)}
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleDarkMode}
      />
    );
  }

  const navTabs: {
    id: AppTabId;
    label: string;
    shortLabel: string;
    icon: typeof Sliders;
  }[] = [
    { id: "entry", label: "Bookings", shortLabel: "Bookings", icon: Sliders },
    { id: "schedule", label: "Live Schedule", shortLabel: "Schedule", icon: Calendar },
    { id: "timeline", label: "Timeline", shortLabel: "Timeline", icon: Mail },
    { id: "revenue", label: "Revenue Analytics", shortLabel: "Revenue", icon: IndianRupee },
    { id: "notes", label: "Studio Scratchpad", shortLabel: "Notes", icon: BookOpen },
    { id: "activity", label: "Activity Log", shortLabel: "Activity", icon: ClipboardList }
  ];

  return (
    <div className="min-h-screen text-[#0F172A] dark:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0B1120] relative overflow-x-hidden font-sans selection:bg-teal-100 selection:text-teal-900 dark:selection:bg-teal-900/60 dark:selection:text-teal-100 pb-10 transition-colors duration-200">
      {/* Ambient backdrop */}
      <InteractiveBackground isDark={isDarkMode} />

      {/* FLOATING ACTION TOAST BOX */}
      {activeToast && (
        <div className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-6 sm:max-w-sm z-50 p-3.5 rounded-xl bg-white dark:bg-slate-900 shadow-lg border border-teal-200 dark:border-teal-800 pointer-events-auto flex items-center gap-3 animate-fadeIn">
          <div className="h-2.5 w-2.5 rounded-full bg-teal-600 dark:bg-teal-400 shrink-0" />
          <p className="text-xs text-slate-800 dark:text-slate-100 font-semibold leading-snug">{activeToast.message}</p>
        </div>
      )}

      {/* TOP MASTER LEVEL HEADER */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 md:px-8 py-3 pointer-events-auto transition-colors duration-200">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
          {/* Left signed-in account indicator on desktop */}
          <div className="hidden lg:flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
            <span className="h-2 w-2 rounded-full bg-teal-500 shrink-0" />
            <span className="truncate" title={supervisorEmail}>
              {supervisorEmail}
            </span>
          </div>

          {/* Centered Studio Wordmark */}
          <div className="flex-1 flex items-center justify-start lg:justify-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0">
              <Disc3 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <h1 className="text-base sm:text-xl md:text-2xl font-extrabold uppercase tracking-[0.16em] text-slate-900 dark:text-white select-none font-sans truncate">
              JAM JUNCTION
            </h1>
          </div>

          {/* Right Controls: Google Sync Reconnect + Dark Mode Toggle + Sign Out */}
          <div className="flex items-center gap-1.5 sm:gap-2 justify-end text-xs shrink-0">
            {!hasWorkspaceToken && (
              <button
                onClick={handleConnectGoogleSync}
                className="bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:text-teal-800 dark:hover:text-teal-200 px-2.5 sm:px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer font-semibold transition-colors text-xs"
                title="Reconnect Gmail & Google Calendar sync"
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Sync Gmail &amp; Cal</span>
                <span className="sm:hidden">Sync</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleDarkMode}
              aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
              title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-amber-300 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer font-semibold transition-colors text-xs"
            >
              {isDarkMode ? (
                <Sun className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Moon className="h-3.5 w-3.5 shrink-0 text-slate-600" />
              )}
              <span className="hidden md:inline">{isDarkMode ? "Light" : "Dark"}</span>
            </button>

            <button
              onClick={handleLogout}
              className="bg-white hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/60 border border-slate-200 dark:border-slate-700 hover:border-rose-200 dark:hover:border-rose-800 text-slate-600 dark:text-slate-200 hover:text-rose-700 dark:hover:text-rose-300 px-2.5 sm:px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer font-semibold transition-colors text-xs"
              title={`Sign out (${supervisorEmail})`}
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* CORE CONTENT BLOCK CONTAINER */}
      <main className="max-w-7xl mx-auto px-3 sm:px-5 md:px-8 pt-4 sm:pt-5 space-y-5 relative z-10">
        {/* RESPONSIVE NAVIGATION TAB BAR */}
        <nav
          aria-label="Studio workspace sections"
          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-1.5 shadow-sm pointer-events-auto transition-colors duration-200"
        >
          <div className="flex flex-wrap sm:grid sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 min-w-[104px] sm:min-w-0 min-h-[40px] px-2.5 sm:px-3 py-2 rounded-xl text-xs sm:text-[13px] font-semibold transition-all duration-150 flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-teal-600 dark:bg-teal-500 text-white dark:text-slate-950 shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-white dark:text-slate-950" : "text-slate-500 dark:text-slate-400"
                    }`}
                  />
                  <span className="hidden lg:inline">{tab.label}</span>
                  <span className="lg:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* IMPORT EXCEL / BOOKINGS MODAL */}
        {isImportModalOpen && (
          <ImportBookingsModal
            onClose={() => setIsImportModalOpen(false)}
            onImportBookings={handleBulkImportBookings}
            onNavigateTab={setActiveTab}
            hasWorkspaceToken={hasWorkspaceToken}
          />
        )}

        {/* RENDER ACTIVE TAB WITH REAL-TIME FIRESTORE DATA */}
        <div className="animate-fadeIn">
          {activeTab === "entry" && (
            <BookingEntry
              onAddBooking={handleAddBooking}
              onNavigateTab={setActiveTab}
              bookings={bookings.filter((b) => !b.timelineRevenueOnly)}
              onUpdateBookingStatus={handleUpdateBookingStatus}
              onUpdateBooking={handleUpdateBooking}
              hasWorkspaceToken={hasWorkspaceToken}
              onOpenImport={() => setIsImportModalOpen(true)}
            />
          )}

          {activeTab === "schedule" && (
            <DailySchedule
              bookings={bookings.filter((b) => !b.timelineRevenueOnly)}
              onUpdateBookingStatus={handleUpdateBookingStatus}
              onUpdateBooking={handleUpdateBooking}
              onDeleteBooking={handleDeleteBooking}
              onClearAllBookings={handleClearAllBookings}
              onOpenImport={() => setIsImportModalOpen(true)}
            />
          )}

          {activeTab === "timeline" && (
            <LogTimeline
              emailLogs={emailLogs}
              bookings={bookings}
              onSendEmailLog={handleSendEmailLog}
              supervisorEmail={supervisorEmail}
              onClearAllLogs={handleClearAllLogs}
              onDeleteTimelineEntry={handleDeleteTimelineEntry}
              onUpdateBookingStatus={handleUpdateBookingStatus}
              onUpdateBooking={handleUpdateBooking}
              onWorkspaceTokenChange={setHasWorkspaceToken}
              onOpenImport={() => setIsImportModalOpen(true)}
            />
          )}

          {activeTab === "revenue" && (
            <RevenueAnalytics
              bookings={bookings}
              onSendEmailLog={handleSendEmailLog}
              userEmail={supervisorEmail}
              onWorkspaceTokenChange={setHasWorkspaceToken}
              isDarkMode={isDarkMode}
              onOpenImport={() => setIsImportModalOpen(true)}
            />
          )}

          {activeTab === "notes" && (
            <StudioNotes
              notes={notes}
              onAddNote={handleAddNote}
              onDeleteNote={handleDeleteNote}
              onUpdateNote={handleUpdateNote}
            />
          )}

          {activeTab === "activity" && (
            <ActivityLog
              auditLogs={auditLogs}
              currentUserEmail={supervisorEmail}
            />
          )}
        </div>
      </main>

      <footer className="max-w-7xl mx-auto px-4 pt-8 pb-2 flex items-center justify-center gap-4 text-xs text-slate-500 dark:text-slate-400 relative z-10">
        <a
          href="/privacy.html"
          onClick={(e) => {
            e.preventDefault();
            navigateLegal("privacy");
          }}
          className="hover:text-teal-700 dark:hover:text-teal-400 underline underline-offset-2 transition-colors"
        >
          Privacy Policy
        </a>
        <span className="text-slate-300 dark:text-slate-700">&bull;</span>
        <a
          href="/terms.html"
          onClick={(e) => {
            e.preventDefault();
            navigateLegal("terms");
          }}
          className="hover:text-teal-700 dark:hover:text-teal-400 underline underline-offset-2 transition-colors"
        >
          Terms of Service
        </a>
      </footer>
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { Booking, StudioNote, EmailLog, BookingStatus } from "./types";
import InteractiveBackground from "./components/InteractiveBackground";
import BookingEntry, { BookingSyncOptions } from "./components/BookingEntry";
import DailySchedule from "./components/DailySchedule";
import RevenueAnalytics from "./components/RevenueAnalytics";
import StudioNotes from "./components/StudioNotes";
import LogTimeline from "./components/LogTimeline";
import LegalPage from "./components/LegalPage";
import LoginPage from "./components/LoginPage";
import { dispatchBookingToAdmins } from "./services/googleWorkspace";
import { 
  db,
  auth,
  testConnection, 
  collection, 
  doc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot, 
  query,
  limit,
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
  Calendar, Sliders, IndianRupee, BookOpen, 
  Mail, RefreshCw, LogOut, LogIn, Loader2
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

const STORAGE_KEYS = {
  bookings: "jam_junction_bookings",
  notes: "jam_junction_notes",
  mail: "jam_junction_mail_logs"
} as const;

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const [legalPage, setLegalPage] = useState<"privacy" | "terms" | null>(() => getLegalPageFromLocation());

  const navigateLegal = (target: "privacy" | "terms" | null) => {
    setLegalPage(target);
    if (typeof window !== "undefined") {
      const nextUrl = target === "privacy" ? "/privacy" : target === "terms" ? "/terms" : "/";
      window.history.pushState({}, "", nextUrl);
    }
  };

  // App persistent state (hydrated locally and synced with Cloud Firestore when Google Workspace is connected)
  const [bookings, setBookings] = useState<Booking[]>(() => readStorage<Booking[]>(STORAGE_KEYS.bookings, []));
  const [notes, setNotes] = useState<StudioNote[]>(() => readStorage<StudioNote[]>(STORAGE_KEYS.notes, []));
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>(() => readStorage<EmailLog[]>(STORAGE_KEYS.mail, []));
  
  // Navigation tabs: BOOKINGS, Live Schedule, Timeline, Revenue Analytics, Studio Scratchpad
  const [activeTab, setActiveTab] = useState<"entry" | "schedule" | "timeline" | "revenue" | "notes">("entry");

  // Required Firebase / Google Auth State (strictly restricted to authorized studio Gmail accounts)
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [skippedAuth, setSkippedAuth] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return sessionStorage.getItem("jam_junction_login_later") === "1";
    } catch {
      return false;
    }
  });
  const [hasWorkspaceToken, setHasWorkspaceToken] = useState<boolean>(() => !!getCachedWorkspaceToken());

  const supervisorEmail = currentUser?.email || ADMIN_EMAIL;
  const isCloudAuthed = !!(currentUser && isAllowedAdminEmail(currentUser.email) && currentUser.emailVerified);

  // Toast notification feedback
  const [activeToast, setActiveToast] = useState<{ id: string; message: string; type: "success" | "info" } | null>(null);

  const showToast = (message: string, type: "success" | "info" = "success") => {
    const id = Math.random().toString();
    setActiveToast({ id, message, type });
    setTimeout(() => {
      setActiveToast((current) => current?.id === id ? null : current);
    }, 5500);
  };

  // Sync local storage whenever state changes
  useEffect(() => {
    writeStorage(STORAGE_KEYS.bookings, bookings);
  }, [bookings]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.notes, notes);
  }, [notes]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.mail, emailLogs);
  }, [emailLogs]);

  // 1. Optional Firebase Auth & Google Workspace Listener + Popstate Handler
  useEffect(() => {
    preloadGoogleIdentityServices().catch(() => {});

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        if (isAllowedAdminEmail(user.email) && user.emailVerified) {
          setCurrentUser(user);
          setAuthError(null);
          setHasWorkspaceToken(!!getCachedWorkspaceToken());
        } else {
          const rejectedEmail = user.email || "Unknown account";
          await logoutAdmin().catch(() => {});
          setCurrentUser(null);
          setHasWorkspaceToken(false);
          setAuthError(`Access Denied: "${rejectedEmail}" is not authorized to access JAM JUNCTION.`);
        }
      } else {
        setCurrentUser(null);
        setHasWorkspaceToken(false);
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
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { user, accessToken } = await loginWithGoogle();
      setCurrentUser(user);
      setSkippedAuth(false);
      try {
        sessionStorage.removeItem("jam_junction_login_later");
      } catch {
        // Ignore storage errors
      }
      setHasWorkspaceToken(!!accessToken);
      showToast(`Signed in as ${user.email}`, "success");
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Google authentication failed.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLoginLater = () => {
    setAuthError(null);
    setSkippedAuth(true);
    try {
      sessionStorage.setItem("jam_junction_login_later", "1");
    } catch {
      // Ignore storage errors
    }
    showToast("Continuing without login. Changes are saved locally in this browser.", "info");
  };

  const handleLogout = async () => {
    try {
      await logoutAdmin();
    } catch {
      // Ignore sign-out errors
    }
    setCurrentUser(null);
    setHasWorkspaceToken(false);
    setSkippedAuth(false);
    try {
      sessionStorage.removeItem("jam_junction_login_later");
    } catch {
      // Ignore storage errors
    }
    setAuthError(null);
  };

  const handleConnectGoogleSync = async () => {
    try {
      await refreshWorkspaceAccessToken();
      setHasWorkspaceToken(true);
      showToast("Gmail & Google Calendar sync connected.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not connect Google sync.", "info");
    }
  };

  // 2. Real-Time Cloud Firestore Sync (only runs when Google Workspace / Firebase Auth is connected)
  const authenticatedUid = currentUser?.uid || null;
  const authenticatedEmail = currentUser?.email || null;

  useEffect(() => {
    if (!authReady || !authenticatedUid || !isAllowedAdminEmail(authenticatedEmail)) {
      return;
    }

    testConnection();

    const bookingsPath = "bookings";
    const testIds = new Set(["b1", "b2", "b3", "b4", "b5", "b6", "b7"]);
    const testBandKeywords = [
      "paranoid sunsets", "symphony of echoes", "riya & friends",
      "velvet anthems", "sublime resonance", "late night beats", "jazz fusion"
    ];

    const bookingsQuery = query(collection(db, bookingsPath), limit(250));
    const unsubscribeBookings = onSnapshot(
      bookingsQuery,
      (snapshot) => {
        const loaded: Booking[] = [];
        for (const docSnap of snapshot.docs) {
          const data = docSnap.data() as Booking;
          const isTest =
            testIds.has(docSnap.id) ||
            (data.clientName && testBandKeywords.some((kw) => data.clientName.toLowerCase().includes(kw)));
          if (!isTest) {
            loaded.push(data);
          }
        }
        loaded.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        setBookings(loaded);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, bookingsPath);
      }
    );

    const notesPath = "studio_notes";
    const notesQuery = query(collection(db, notesPath), limit(150));
    const unsubscribeNotes = onSnapshot(
      notesQuery,
      (snapshot) => {
        const loadedNotes: StudioNote[] = [];
        snapshot.forEach((docSnap) => {
          loadedNotes.push(docSnap.data() as StudioNote);
        });
        loadedNotes.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
        setNotes(loadedNotes);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, notesPath);
      }
    );

    const mailPath = "mail";
    const mailQuery = query(collection(db, mailPath), limit(250));
    const unsubscribeMail = onSnapshot(
      mailQuery,
      (snapshot) => {
        const loadedLogs: EmailLog[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const isTest =
            docSnap.id.startsWith("e_init_") ||
            (data.clientName && testBandKeywords.some((kw) => data.clientName.toLowerCase().includes(kw))) ||
            (data.subject && testBandKeywords.some((kw) => data.subject.toLowerCase().includes(kw)));

          if (!isTest) {
            loadedLogs.push({
              id: docSnap.id,
              recipient: data.to || supervisorEmail,
              clientName: data.clientName || undefined,
              phoneNumber: data.phoneNumber || undefined,
              subject: data.subject || "JAM JUNCTION Notification",
              body: data.body || "",
              type:
                data.subject?.includes("Analytics") || data.subject?.includes("Statement")
                  ? "report"
                  : data.subject?.includes("Reminder") || data.subject?.includes("Alert")
                  ? "reminder"
                  : "confirmation",
              timestamp: data.createdAt || new Date().toISOString(),
              status: data.status === "failed" ? "failed" : "sent",
              bookingId: data.bookingId,
              hours: data.hours,
              totalAmount: data.totalAmount
            });
          }
        });

        loadedLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        setEmailLogs(loadedLogs);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, mailPath);
      }
    );

    return () => {
      unsubscribeBookings();
      unsubscribeNotes();
      unsubscribeMail();
    };
  }, [authReady, authenticatedUid, authenticatedEmail, supervisorEmail]);

  // Save Booking + Dispatch via Real Gmail API & Google Calendar API to both authorized Gmail IDs
  const handleAddBooking = async (newBooking: Booking, syncOptions: BookingSyncOptions) => {
    const bookingsPath = "bookings";
    const mailPath = "mail";
    try {
      let dispatchErrors: string[] = [];
      if (isCloudAuthed && (syncOptions.sendGmail || syncOptions.addCalendar) && !getCachedWorkspaceToken()) {
        try {
          await refreshWorkspaceAccessToken();
          setHasWorkspaceToken(true);
        } catch (err: unknown) {
          dispatchErrors.push(err instanceof Error ? err.message : "Google sync authorization cancelled or failed.");
        }
      }

      setBookings((prev) => [newBooking, ...prev.filter((b) => b.id !== newBooking.id)]);

      const bookingPayload: Record<string, unknown> = {
        id: newBooking.id,
        clientName: newBooking.clientName,
        date: newBooking.date,
        timeSlot: newBooking.timeSlot,
        type: newBooking.type,
        defaultRate: newBooking.defaultRate,
        overrideRate: newBooking.overrideRate,
        finalRate: newBooking.finalRate,
        hours: newBooking.hours,
        totalAmount: newBooking.totalAmount,
        status: newBooking.status,
        equipment: newBooking.equipment || [],
        customRequests: newBooking.customRequests || "",
        reminderSent: newBooking.reminderSent,
        createdAt: newBooking.createdAt
      };
      if (newBooking.phoneNumber) {
        bookingPayload.phoneNumber = newBooking.phoneNumber;
      }

      if (isCloudAuthed) {
        await setDoc(doc(db, bookingsPath, newBooking.id), bookingPayload);
      }

      let gmailSent = false;
      let calendarCreated = false;

      if ((syncOptions.sendGmail || syncOptions.addCalendar) && getCachedWorkspaceToken()) {
        try {
          const result = await dispatchBookingToAdmins(newBooking, syncOptions);
          gmailSent = result.gmailSent;
          calendarCreated = result.calendarCreated;
          dispatchErrors = [...dispatchErrors, ...result.errors];
          setHasWorkspaceToken(!!getCachedWorkspaceToken());
        } catch (err: unknown) {
          dispatchErrors.push(err instanceof Error ? err.message : "Google sync authorization failed.");
        }
      }

      const recipientsStr = ALLOWED_ADMIN_EMAILS.join(", ");
      const mailId = "mail_" + Date.now() + "_" + Math.random().toString(36).substring(2, 8);
      const syncStatusNotes = [
        gmailSent ? "Gmail Sent: Yes" : syncOptions.sendGmail ? "Gmail Sent: Failed" : "Gmail Sent: Skipped",
        calendarCreated ? "Google Calendar Event: Added" : syncOptions.addCalendar ? "Google Calendar Event: Failed" : "Google Calendar Event: Skipped",
        ...(dispatchErrors.length > 0 ? [`Details: ${dispatchErrors.join(" | ")}`] : [])
      ].join("\n");

      const emailPayload: Record<string, unknown> = {
        to: recipientsStr,
        adminAlertTo: supervisorEmail,
        clientName: newBooking.clientName,
        subject: `🎸 ${newBooking.clientName} — Booking Confirmed (${newBooking.type}, ${newBooking.timeSlot}, ${newBooking.hours} hrs @ ₹${newBooking.finalRate}/hr)`,
        body: `Booking Confirmed — JAM JUNCTION\n\nClient / Band Name: ${newBooking.clientName}\n${newBooking.phoneNumber ? `📞 Contact Phone: ${newBooking.phoneNumber}\n` : ""}📅 Date: ${newBooking.date}\n🕒 Slot: ${newBooking.timeSlot}\n⏱️ Duration: ${newBooking.hours} Hour${newBooking.hours !== 1 ? "s" : ""}\n🎸 Session Type: ${newBooking.type} Session (@ ₹${newBooking.finalRate}/hr)\n🎧 Total Bill: ₹${newBooking.totalAmount}\n\nRecipients: ${recipientsStr}\n${syncStatusNotes}`,
        bookingId: newBooking.id,
        hours: newBooking.hours,
        totalAmount: newBooking.totalAmount,
        status: dispatchErrors.length > 0 && !gmailSent && !calendarCreated ? "failed" : "sent",
        createdAt: new Date().toISOString()
      };
      if (newBooking.phoneNumber) {
        emailPayload.phoneNumber = newBooking.phoneNumber;
      }

      const newEmailLog: EmailLog = {
        id: mailId,
        recipient: recipientsStr,
        clientName: newBooking.clientName,
        ...(newBooking.phoneNumber ? { phoneNumber: newBooking.phoneNumber } : {}),
        subject: String(emailPayload.subject),
        body: String(emailPayload.body),
        type: "confirmation",
        timestamp: String(emailPayload.createdAt),
        status: emailPayload.status === "failed" ? "failed" : "sent",
        bookingId: newBooking.id,
        hours: newBooking.hours,
        totalAmount: newBooking.totalAmount
      };
      setEmailLogs((prev) => [newEmailLog, ...prev.filter((l) => l.id !== mailId)]);

      if (isCloudAuthed) {
        await setDoc(doc(db, mailPath, mailId), emailPayload);
      }

      if (gmailSent && calendarCreated) {
        showToast(`✓ Booking saved, emailed via Gmail & added to Google Calendar for both owners!`, "success");
      } else if (gmailSent || calendarCreated) {
        const channel = gmailSent ? "Gmail" : "Google Calendar";
        showToast(
          `✓ Booking saved & synced via ${channel}${dispatchErrors.length ? ` (${dispatchErrors[0]})` : "."}`,
          "success"
        );
      } else if (dispatchErrors.length > 0) {
        showToast(`✓ Booking saved. Google sync note: ${dispatchErrors[0]}`, "info");
      } else {
        showToast(`✓ Booking for "${newBooking.clientName}" confirmed!`, "success");
      }
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, bookingsPath);
      showToast("Saved locally. Cloud sync could not be completed.", "info");
    }
  };

  const handleUpdateBookingStatus = async (id: string, newStatus: BookingStatus, updates?: Partial<Booking>) => {
    const bookingsPath = "bookings";
    try {
      const existing = bookings.find((b) => b.id === id);
      const updateData: Record<string, unknown> = { status: newStatus, ...(updates || {}) };

      if (newStatus === "Live Now" && !existing?.startedAt) {
        updateData.startedAt = new Date().toISOString();
      }

      setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, ...updateData } : b)));
      if (isCloudAuthed) {
        await updateDoc(doc(db, bookingsPath, id), updateData);
      }
      const client = bookings.find((b) => b.id === id);
      showToast(`Status updated: ${newStatus} for ${client?.clientName || "session"}.`, "info");
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, bookingsPath);
      showToast("Status updated locally. Cloud sync failed.", "info");
    }
  };

  const handleUpdateBooking = async (id: string, updates: Partial<Booking>) => {
    const bookingsPath = "bookings";
    try {
      setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, ...updates } : b)));
      if (isCloudAuthed) {
        await updateDoc(doc(db, bookingsPath, id), updates);
      }
      showToast("Booking updated.", "info");
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, bookingsPath);
      showToast("Updated locally. Cloud sync failed.", "info");
    }
  };

  const handleDeleteBooking = async (id: string) => {
    const bookingsPath = "bookings";
    try {
      setBookings((prev) => prev.filter((b) => b.id !== id));
      if (isCloudAuthed) {
        await deleteDoc(doc(db, bookingsPath, id));
      }
      showToast("Booking permanently removed from studio records.", "info");
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, bookingsPath);
      showToast("Removed locally. Cloud sync failed.", "info");
    }
  };

  const handleClearAllBookings = async () => {
    const bookingsPath = "bookings";
    try {
      if (isCloudAuthed) {
        for (const b of bookings) {
          await deleteDoc(doc(db, bookingsPath, b.id)).catch(() => {});
        }
      }
      setBookings([]);
      localStorage.removeItem(STORAGE_KEYS.bookings);
      showToast("All scheduled sessions cleared.", "info");
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, bookingsPath);
      showToast("Cleared locally. Some cloud records may remain.", "info");
    }
  };

  const handleClearAllLogs = async () => {
    const mailPath = "mail";
    try {
      if (isCloudAuthed) {
        for (const l of emailLogs) {
          await deleteDoc(doc(db, mailPath, l.id)).catch(() => {});
        }
      }
      setEmailLogs([]);
      localStorage.removeItem(STORAGE_KEYS.mail);
      showToast("All timeline logs cleared.", "info");
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, mailPath);
      showToast("Cleared locally. Some cloud logs may remain.", "info");
    }
  };

  const handleAddNote = async (newNote: StudioNote) => {
    const notesPath = "studio_notes";
    try {
      setNotes((prev) => [newNote, ...prev.filter((n) => n.id !== newNote.id)]);
      if (isCloudAuthed) {
        await setDoc(doc(db, notesPath, newNote.id), newNote);
      }
      showToast("✓ Scratchpad memo saved.", "success");
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, notesPath);
      showToast("Memo saved locally. Cloud sync failed.", "info");
    }
  };

  const handleDeleteNote = async (id: string) => {
    const notesPath = "studio_notes";
    try {
      setNotes((prev) => prev.filter((n) => n.id !== id));
      if (isCloudAuthed) {
        await deleteDoc(doc(db, notesPath, id));
      }
      showToast("Memo removed.", "info");
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, notesPath);
      showToast("Memo removed locally. Cloud sync failed.", "info");
    }
  };

  const handleUpdateNote = async (updatedNote: StudioNote) => {
    const notesPath = "studio_notes";
    try {
      setNotes((prev) => prev.map((n) => (n.id === updatedNote.id ? updatedNote : n)));
      if (isCloudAuthed) {
        await setDoc(doc(db, notesPath, updatedNote.id), updatedNote);
      }
      showToast("Memo updated.", "info");
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, notesPath);
      showToast("Memo updated locally. Cloud sync failed.", "info");
    }
  };

  const handleSendEmailLog = async (log: EmailLog) => {
    setEmailLogs((current) => [log, ...current]);
    if (isCloudAuthed) {
      try {
        const payload: Record<string, unknown> = {
          to: log.recipient,
          subject: log.subject,
          body: log.body,
          status: log.status,
          createdAt: log.timestamp
        };
        if (log.clientName) payload.clientName = log.clientName;
        if (log.phoneNumber) payload.phoneNumber = log.phoneNumber;
        if (log.bookingId) payload.bookingId = log.bookingId;
        if (typeof log.hours === "number") payload.hours = log.hours;
        if (typeof log.totalAmount === "number") payload.totalAmount = log.totalAmount;

        await setDoc(doc(db, "mail", log.id), payload);
      } catch (err) {
        console.warn("Mail write error:", err);
      }
    }
    showToast(`📬 Timeline entry logged for ${log.clientName || log.recipient}`, "success");
  };

  // Public Privacy Policy & Terms of Service pages
  if (legalPage) {
    return (
      <LegalPage
        type={legalPage}
        onBack={() => navigateLegal(null)}
        onSwitchType={(next) => navigateLegal(next)}
      />
    );
  }

  // Wait for Firebase Auth session restoration before rendering login or dashboard
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] text-[#F5F5F7] relative flex items-center justify-center font-sans">
        <InteractiveBackground />
        <div className="relative z-10 flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 text-purple-400 animate-spin" />
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-white/60">
            Checking session...
          </p>
        </div>
      </div>
    );
  }

  // Enforce Google login unless user chooses "Login Later" for local-only access
  if (!isCloudAuthed && !skippedAuth) {
    return (
      <LoginPage
        onGoogleLogin={handleGoogleLogin}
        onLoginLater={handleLoginLater}
        isLoading={authLoading}
        error={authError}
        onClearError={() => setAuthError(null)}
        onNavigateLegal={(target) => navigateLegal(target)}
      />
    );
  }

  return (
    <div className="min-h-screen text-[#F5F5F7] bg-[#0A0A0A] relative overflow-x-hidden font-sans selection:bg-purple-500/30 selection:text-white pb-8">
      
      {/* Dynamic drifting canvas behind the glass cards */}
      <InteractiveBackground />

      {/* FLOATING ACTION TOAST BOX */}
      {activeToast && (
        <div className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-6 sm:max-w-sm z-50 p-3.5 rounded-xl glass-popup shadow-xl pointer-events-auto border border-purple-500/40 flex items-center gap-3 animate-fadeIn">
          <div className="h-2 w-2 rounded-full bg-purple-500 animate-ping shrink-0" />
          <p className="text-xs text-white font-semibold">{activeToast.message}</p>
        </div>
      )}

      {/* TOP MASTER LEVEL HEADER */}
      <header className="sticky top-0 z-40 bg-black/45 backdrop-filter backdrop-blur-md border-b border-white/5 px-3 sm:px-4 md:px-8 py-2.5 sm:py-3 pointer-events-auto">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
          
          {/* Centered Large Bold Single Color Brand Title */}
          <div className="flex-1 flex items-center justify-start sm:justify-center min-w-0">
            <h1 className="text-lg sm:text-2xl md:text-3xl font-black uppercase tracking-widest text-white select-none drop-shadow-md font-sans truncate">
              JAM JUNCTION
            </h1>
          </div>

          {/* Right Controls: Google Sync Connect & Owner Sign In / Sign Out */}
          <div className="flex items-center gap-2 justify-end text-xs font-mono shrink-0">
            {isCloudAuthed ? (
              <>
                <span
                  className="hidden md:inline-block text-[11px] text-white/55 truncate max-w-[200px]"
                  title={currentUser?.email || ""}
                >
                  {currentUser?.email}
                </span>
                {!hasWorkspaceToken && (
                  <button
                    onClick={handleConnectGoogleSync}
                    className="bg-purple-600/20 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer font-bold transition-all duration-300 text-[11px] sm:text-xs"
                    title="Connect Gmail & Google Calendar sync"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span className="hidden sm:inline">Connect Gmail/Cal</span>
                    <span className="sm:hidden">Sync</span>
                  </button>
                )}
                <button
                  onClick={handleLogout}
                  className="bg-white/5 hover:bg-red-500/20 border border-white/10 hover:border-red-400/40 text-white/75 hover:text-red-200 px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer font-bold transition-all duration-300 text-[11px] sm:text-xs"
                  title={`Sign out (${currentUser?.email || "Admin"})`}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </>
            ) : (
              <button
                onClick={handleLogout}
                className="bg-purple-600/20 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer font-bold transition-all duration-300 text-[11px] sm:text-xs"
                title="Go to Google Sign-In"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>

        </div>
      </header>

      {/* CORE CONTENT BLOCK CONTAINER */}
      <main className="max-w-7xl mx-auto px-2.5 sm:px-4 md:px-8 pt-2.5 sm:pt-3 space-y-3 relative z-10">
        
        {/* INTERACTIVE NAVIGATION TABS: BOOKINGS, Live Schedule, Timeline, Revenue Analytics, Studio Scratchpad */}
        <div className="grid grid-cols-5 sm:flex sm:items-center gap-1 bg-black/40 p-1 rounded-2xl border border-white/5 max-w-4xl pointer-events-auto">
          <button
            onClick={() => setActiveTab("entry")}
            className={`sm:flex-1 text-center font-bold text-[10px] sm:text-xs uppercase py-2 px-1 sm:px-2 rounded-xl transition duration-300 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 cursor-pointer ${
              activeTab === "entry"
                ? "bg-gradient-to-r from-[#1E1E2E] to-purple-950/40 text-white border border-purple-500/40 shadow-inner shadow-purple-500/10"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <Sliders className="h-4 w-4 shrink-0" />
            <span className="sm:hidden truncate w-full">Bookings</span>
            <span className="hidden sm:inline">BOOKINGS</span>
          </button>

          <button
            onClick={() => setActiveTab("schedule")}
            className={`sm:flex-1 text-center font-bold text-[10px] sm:text-xs uppercase py-2 px-1 sm:px-2 rounded-xl transition duration-300 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 cursor-pointer ${
              activeTab === "schedule"
                ? "bg-gradient-to-r from-[#1E1E2E] to-purple-950/40 text-white border border-purple-500/40 shadow-inner"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <Calendar className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Live Schedule</span>
            <span className="sm:hidden truncate w-full">Schedule</span>
          </button>

          {/* TIMELINE TAB */}
          <button
            onClick={() => setActiveTab("timeline")}
            className={`sm:flex-1 text-center font-bold text-[10px] sm:text-xs uppercase py-2 px-1 sm:px-2 rounded-xl transition duration-300 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 cursor-pointer ${
              activeTab === "timeline"
                ? "bg-gradient-to-r from-[#1E1E2E] to-purple-950/40 text-white border border-purple-500/40 shadow-inner"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <Mail className="h-4 w-4 shrink-0" />
            <span className="truncate w-full sm:w-auto">Timeline</span>
          </button>

          {/* REVENUE TAB */}
          <button
            onClick={() => setActiveTab("revenue")}
            className={`sm:flex-1 text-center font-bold text-[10px] sm:text-xs uppercase py-2 px-1 sm:px-2 rounded-xl transition duration-300 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 cursor-pointer ${
              activeTab === "revenue"
                ? "bg-gradient-to-r from-[#1E1E2E] to-purple-950/40 text-white border border-purple-500/40 shadow-inner"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <IndianRupee className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Revenue Analytics</span>
            <span className="sm:hidden truncate w-full">Revenue</span>
          </button>

          <button
            onClick={() => setActiveTab("notes")}
            className={`sm:flex-1 text-center font-bold text-[10px] sm:text-xs uppercase py-2 px-1 sm:px-2 rounded-xl transition duration-300 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 cursor-pointer ${
              activeTab === "notes"
                ? "bg-gradient-to-r from-[#1E1E2E] to-purple-950/40 text-white border border-purple-500/40 shadow-inner"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Studio Scratchpad</span>
            <span className="sm:hidden truncate w-full">Notes</span>
          </button>
        </div>

        {/* RENDER ACTIVE TAB WITH REAL-TIME FIRESTORE DATA */}
        <div className="animate-fadeIn">
          {activeTab === "entry" && (
            <BookingEntry 
              onAddBooking={handleAddBooking} 
              onNavigateTab={setActiveTab}
              bookings={bookings}
              onUpdateBookingStatus={handleUpdateBookingStatus}
              onUpdateBooking={handleUpdateBooking}
              hasWorkspaceToken={hasWorkspaceToken}
            />
          )}

          {activeTab === "schedule" && (
            <DailySchedule 
              bookings={bookings}
              onUpdateBookingStatus={handleUpdateBookingStatus}
              onUpdateBooking={handleUpdateBooking}
              onDeleteBooking={handleDeleteBooking}
              onClearAllBookings={handleClearAllBookings}
            />
          )}

          {activeTab === "timeline" && (
            <LogTimeline 
              emailLogs={emailLogs}
              bookings={bookings}
              onSendEmailLog={handleSendEmailLog}
              supervisorEmail={supervisorEmail}
              onClearAllLogs={handleClearAllLogs}
              onUpdateBookingStatus={handleUpdateBookingStatus}
            />
          )}

          {activeTab === "revenue" && (
            <RevenueAnalytics 
              bookings={bookings}
              onSendEmailLog={handleSendEmailLog}
              userEmail={supervisorEmail}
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
        </div>

      </main>

      <footer className="max-w-7xl mx-auto px-4 pt-6 pb-2 flex items-center justify-center gap-4 text-[11px] font-mono text-gray-500 relative z-10">
        <a
          href="/privacy.html"
          onClick={(e) => {
            e.preventDefault();
            navigateLegal("privacy");
          }}
          className="hover:text-purple-300 underline transition-colors"
        >
          Privacy Policy
        </a>
        <span>&bull;</span>
        <a
          href="/terms.html"
          onClick={(e) => {
            e.preventDefault();
            navigateLegal("terms");
          }}
          className="hover:text-purple-300 underline transition-colors"
        >
          Terms of Service
        </a>
      </footer>

    </div>
  );
}

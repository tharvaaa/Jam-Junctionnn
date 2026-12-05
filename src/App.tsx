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
  handleFirestoreError, 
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
  Mail, RefreshCw, LogOut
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

const LOCAL_BACKUP_KEYS = {
  bookings: "jam_junction_bookings_cache",
  notes: "jam_junction_notes_cache",
  mail: "jam_junction_mail_cache"
} as const;

function readLocalCache<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalCache<T>(key: string, value: T): void {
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

  // App persistent state synced via Cloud Firestore for both authorized owners
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notes, setNotes] = useState<StudioNote[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  
  // Navigation tabs: BOOKINGS, Live Schedule, Timeline, Revenue Analytics, Studio Scratchpad
  const [activeTab, setActiveTab] = useState<"entry" | "schedule" | "timeline" | "revenue" | "notes">("entry");

  // Firebase Auth & Google Workspace OAuth State
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [googleSessionEmail, setGoogleSessionEmail] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [hasWorkspaceToken, setHasWorkspaceToken] = useState<boolean>(() => !!getCachedWorkspaceToken());

  const isCloudAuthed = !!(currentUser && isAllowedAdminEmail(currentUser.email) && currentUser.emailVerified);
  const isAuthenticated = isCloudAuthed || isAllowedAdminEmail(googleSessionEmail);
  const supervisorEmail = currentUser?.email || googleSessionEmail || ADMIN_EMAIL;

  // Toast notification feedback
  const [activeToast, setActiveToast] = useState<{ id: string; message: string; type: "success" | "info" } | null>(null);

  const showToast = (message: string, type: "success" | "info" = "success") => {
    const id = Math.random().toString();
    setActiveToast({ id, message, type });
    setTimeout(() => {
      setActiveToast((current) => current?.id === id ? null : current);
    }, 5500);
  };

  // Keep local backup updated when authenticated
  useEffect(() => {
    if (!isAuthenticated) return;
    writeLocalCache(LOCAL_BACKUP_KEYS.bookings, bookings);
  }, [bookings, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    writeLocalCache(LOCAL_BACKUP_KEYS.notes, notes);
  }, [notes, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    writeLocalCache(LOCAL_BACKUP_KEYS.mail, emailLogs);
  }, [emailLogs, isAuthenticated]);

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
    try {
      const result = await loginWithGoogle();
      setCurrentUser(result.user);
      setGoogleSessionEmail(result.email);
      setHasWorkspaceToken(!!result.accessToken);

      if (!result.cloudSynced) {
        setBookings(readLocalCache<Booking[]>(LOCAL_BACKUP_KEYS.bookings, []));
        setNotes(readLocalCache<StudioNote[]>(LOCAL_BACKUP_KEYS.notes, []));
        setEmailLogs(readLocalCache<EmailLog[]>(LOCAL_BACKUP_KEYS.mail, []));
        showToast(
          result.firebaseNotice || `Signed in as ${result.email} with Gmail & Google Calendar sync active.`,
          "info"
        );
      } else {
        showToast(`Signed in as ${result.email}. Gmail, Google Calendar & Cloud Firestore synced.`, "success");
      }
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
      setAuthError(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not sign out.", "info");
    }
  };

  const handleConnectGoogleSync = async () => {
    try {
      await refreshWorkspaceAccessToken(supervisorEmail);
      setHasWorkspaceToken(true);
      showToast("Gmail & Google Calendar sync reconnected for both studio accounts.", "success");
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
        handleFirestoreError(error, OperationType.LIST, bookingsPath);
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
        handleFirestoreError(error, OperationType.LIST, notesPath);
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
        handleFirestoreError(error, OperationType.LIST, mailPath);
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
      if ((syncOptions.sendGmail || syncOptions.addCalendar) && !getCachedWorkspaceToken()) {
        try {
          await refreshWorkspaceAccessToken();
          setHasWorkspaceToken(true);
        } catch (err: unknown) {
          dispatchErrors.push(err instanceof Error ? err.message : "Google sync authorization cancelled or failed.");
        }
      }

      setBookings((prev) => [newBooking, ...prev.filter((b) => b.id !== newBooking.id)]);

      const bookingPayload: Record<string, unknown> = {
        id: newBooking.id.slice(0, 128),
        clientName: newBooking.clientName.slice(0, 150),
        date: newBooking.date.slice(0, 30),
        timeSlot: newBooking.timeSlot.slice(0, 60),
        type: newBooking.type,
        defaultRate: newBooking.defaultRate,
        overrideRate: newBooking.overrideRate,
        finalRate: newBooking.finalRate,
        hours: newBooking.hours,
        totalAmount: newBooking.totalAmount,
        status: newBooking.status,
        equipment: (newBooking.equipment || []).slice(0, 25),
        customRequests: (newBooking.customRequests || "").slice(0, 1000),
        reminderSent: newBooking.reminderSent,
        createdAt: newBooking.createdAt.slice(0, 50)
      };
      if (newBooking.phoneNumber) {
        bookingPayload.phoneNumber = newBooking.phoneNumber.slice(0, 30);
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
        to: recipientsStr.slice(0, 200),
        adminAlertTo: supervisorEmail.slice(0, 200),
        clientName: newBooking.clientName.slice(0, 150),
        subject: `🎸 ${newBooking.clientName} — Booking Confirmed (${newBooking.type}, ${newBooking.timeSlot}, ${newBooking.hours} hrs @ ₹${newBooking.finalRate}/hr)`.slice(0, 300),
        body: `Booking Confirmed — JAM JUNCTION\n\nClient / Band Name: ${newBooking.clientName}\n${newBooking.phoneNumber ? `📞 Contact Phone: ${newBooking.phoneNumber}\n` : ""}📅 Date: ${newBooking.date}\n🕒 Slot: ${newBooking.timeSlot}\n⏱️ Duration: ${newBooking.hours} Hour${newBooking.hours !== 1 ? "s" : ""}\n🎸 Session Type: ${newBooking.type} Session (@ ₹${newBooking.finalRate}/hr)\n🎧 Total Bill: ₹${newBooking.totalAmount}\n\nRecipients: ${recipientsStr}\n${syncStatusNotes}`.slice(0, 24900),
        bookingId: newBooking.id.slice(0, 128),
        hours: newBooking.hours,
        totalAmount: newBooking.totalAmount,
        status: dispatchErrors.length > 0 && !gmailSent && !calendarCreated ? "failed" : "sent",
        createdAt: new Date().toISOString()
      };
      if (newBooking.phoneNumber) {
        emailPayload.phoneNumber = newBooking.phoneNumber.slice(0, 30);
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
      handleFirestoreError(err, OperationType.WRITE, bookingsPath);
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
      handleFirestoreError(err, OperationType.UPDATE, bookingsPath);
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
      handleFirestoreError(err, OperationType.UPDATE, bookingsPath);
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
      handleFirestoreError(err, OperationType.DELETE, bookingsPath);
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
      showToast("All scheduled sessions cleared.", "info");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, bookingsPath);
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
      showToast("All timeline logs cleared.", "info");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, mailPath);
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
      handleFirestoreError(err, OperationType.WRITE, notesPath);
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
      handleFirestoreError(err, OperationType.DELETE, notesPath);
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
      handleFirestoreError(err, OperationType.UPDATE, notesPath);
    }
  };

  const handleSendEmailLog = async (log: EmailLog) => {
    setEmailLogs((current) => [log, ...current.filter((l) => l.id !== log.id)]);
    if (isCloudAuthed) {
      try {
        const payload: Record<string, unknown> = {
          to: log.recipient.slice(0, 200),
          subject: log.subject.slice(0, 300),
          body: log.body.slice(0, 24900),
          status: log.status,
          createdAt: log.timestamp.slice(0, 50)
        };
        if (log.clientName) payload.clientName = log.clientName.slice(0, 150);
        if (log.phoneNumber) payload.phoneNumber = log.phoneNumber.slice(0, 30);
        if (log.bookingId) payload.bookingId = log.bookingId.slice(0, 128);
        if (typeof log.hours === "number") payload.hours = log.hours;
        if (typeof log.totalAmount === "number") payload.totalAmount = log.totalAmount;

        await setDoc(doc(db, "mail", log.id), payload);
      } catch (err) {
        console.warn("Mail write error:", err);
      }
    }
    showToast(`📬 Timeline entry logged for ${log.clientName || log.recipient}`, "success");
  };

  // Public Privacy Policy & Terms of Service pages (accessible without login)
  if (legalPage) {
    return (
      <LegalPage
        type={legalPage}
        onBack={() => navigateLegal(null)}
        onSwitchType={(next) => navigateLegal(next)}
      />
    );
  }

  // Wait for initial Firebase Auth state check
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] text-white flex items-center justify-center relative overflow-hidden">
        <InteractiveBackground />
        <div className="relative z-10 flex flex-col items-center gap-3">
          <div className="h-8 w-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-mono uppercase tracking-widest text-gray-400">
            Loading JAM JUNCTION...
          </span>
        </div>
      </div>
    );
  }

  // Gate dashboard behind Google Auth LoginPage for the two authorized studio accounts
  if (!isAuthenticated) {
    return (
      <LoginPage
        onGoogleLogin={handleGoogleLogin}
        authError={authError}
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
          
          {/* Left spacer on desktop to keep brand centered */}
          <div className="hidden md:flex items-center gap-2 text-[11px] font-mono text-gray-400 truncate max-w-[230px]">
            <span className="truncate" title={supervisorEmail}>{supervisorEmail}</span>
          </div>

          {/* Centered Large Bold Single Color Brand Title */}
          <div className="flex-1 flex items-center justify-start sm:justify-center min-w-0">
            <h1 className="text-lg sm:text-2xl md:text-3xl font-black uppercase tracking-widest text-white select-none drop-shadow-md font-sans truncate">
              JAM JUNCTION
            </h1>
          </div>

          {/* Right Controls: Google Sync Reconnect (if in-memory token cleared after reload) + Sign Out */}
          <div className="flex items-center gap-2 justify-end text-xs font-mono shrink-0">
            {!hasWorkspaceToken && (
              <button
                onClick={handleConnectGoogleSync}
                className="bg-purple-600/20 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer font-bold transition-all duration-300 text-[11px] sm:text-xs"
                title="Reconnect Gmail & Google Calendar sync"
              >
                <RefreshCw className="h-3 w-3" />
                <span className="hidden sm:inline">Sync Gmail/Cal</span>
                <span className="sm:hidden">Sync</span>
              </button>
            )}

            <button
              onClick={handleLogout}
              className="bg-white/5 hover:bg-red-950/50 border border-white/10 hover:border-red-500/40 text-gray-300 hover:text-red-200 px-2.5 sm:px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer font-bold transition-all duration-300 text-[11px] sm:text-xs"
              title={`Sign out (${supervisorEmail})`}
            >
              <LogOut className="h-3 w-3" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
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
              onWorkspaceTokenChange={setHasWorkspaceToken}
            />
          )}

          {activeTab === "revenue" && (
            <RevenueAnalytics 
              bookings={bookings}
              onSendEmailLog={handleSendEmailLog}
              userEmail={supervisorEmail}
              onWorkspaceTokenChange={setHasWorkspaceToken}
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

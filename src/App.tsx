/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { Booking, StudioNote, EmailLog, BookingStatus } from "./types";
import InteractiveBackground from "./components/InteractiveBackground";
import BookingEntry from "./components/BookingEntry";
import DailySchedule from "./components/DailySchedule";
import RevenueAnalytics from "./components/RevenueAnalytics";
import StudioNotes from "./components/StudioNotes";
import LogTimeline from "./components/LogTimeline";
import LoginPage from "./components/LoginPage";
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
  onAuthStateChanged,
  isAllowedAdminEmail,
  logoutAdmin,
  User
} from "./firebase";

import { 
  Calendar, Sliders, IndianRupee, BookOpen, 
  Mail, LogOut
} from "lucide-react";

export default function App() {
  // App persistent state from Cloud Firestore
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notes, setNotes] = useState<StudioNote[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  
  // Navigation tabs: BOOKINGS, Live Schedule, Timeline, Revenue Analytics, Studio Scratchpad
  const [activeTab, setActiveTab] = useState<"entry" | "schedule" | "timeline" | "revenue" | "notes">("entry");

  // Google Auth State
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const supervisorEmail = currentUser?.email || ADMIN_EMAIL;

  // Toast notification feedback
  const [activeToast, setActiveToast] = useState<{ id: string; message: string; type: "success" | "info" } | null>(null);

  const showToast = (message: string, type: "success" | "info" = "success") => {
    const id = Math.random().toString();
    setActiveToast({ id, message, type });
    setTimeout(() => {
      setActiveToast((current) => current?.id === id ? null : current);
    }, 4500);
  };

  // 1. Initial Connection Test & Firebase Google Auth Subscription
  useEffect(() => {
    testConnection();

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        if (isAllowedAdminEmail(user.email) && user.emailVerified) {
          setCurrentUser(user);
          setAuthError(null);
        } else {
          await logoutAdmin().catch(() => {});
          setCurrentUser(null);
          setAuthError(
            `Access Denied: "${user.email || "This account"}" is not authorized to access JAM JUNCTION.`
          );
        }
      } else {
        setCurrentUser(null);
      }
      setAuthReady(true);
    });

    return () => unsubscribeAuth();
  }, []);

  const handleLogout = async () => {
    await logoutAdmin().catch(() => {});
    setCurrentUser(null);
    setBookings([]);
    setNotes([]);
    setEmailLogs([]);
  };

  // 2. Real-Time Cloud Firestore Sync (Gated strictly on verified allowlisted Google Auth)
  const authenticatedUid = currentUser?.uid || null;
  const authenticatedEmail = currentUser?.email || null;

  useEffect(() => {
    if (!authReady || !authenticatedUid || !isAllowedAdminEmail(authenticatedEmail)) {
      return;
    }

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

  // Sync state helpers connected to Cloud Firestore
  const handleAddBooking = async (newBooking: Booking) => {
    const bookingsPath = "bookings";
    const mailPath = "mail";
    try {
      setBookings((prev) => [newBooking, ...prev.filter((b) => b.id !== newBooking.id)]);

      // Ensure no undefined values are sent to Firestore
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

      await setDoc(doc(db, bookingsPath, newBooking.id), bookingPayload);

      const clientEmail = `${newBooking.clientName.trim().replace(/\s+/g, "").toLowerCase()}@gmail.com`;
      const mailId = "mail_" + Date.now() + "_" + Math.random().toString(36).substring(2, 8);

      const emailPayload: Record<string, unknown> = {
        to: clientEmail,
        adminAlertTo: supervisorEmail,
        clientName: newBooking.clientName,
        subject: `🎸 ${newBooking.clientName} — Booking Confirmed (${newBooking.type}, ${newBooking.timeSlot}, ${newBooking.hours} hrs @ ₹${newBooking.finalRate}/hr)`,
        body: `Hi ${newBooking.clientName},\n\nYour session has been confirmed in JAM JUNCTION Studio Schedule!\n\nClient / Band Name: ${newBooking.clientName}\n${newBooking.phoneNumber ? `📞 Contact Phone: ${newBooking.phoneNumber}\n` : ""}📅 Date: ${newBooking.date}\n🕒 Slot (24h): ${newBooking.timeSlot}\n⏱️ Duration: ${newBooking.hours} Hour${newBooking.hours !== 1 ? "s" : ""}\n🎸 Session Type: ${newBooking.type} Session (@ ₹${newBooking.finalRate}/hr)\n🎧 Total Bill: ₹${newBooking.totalAmount}\n\n[DISPATCH AUDIT ALERT]\nLogged for studio supervisor: ${supervisorEmail}`,
        bookingId: newBooking.id,
        hours: newBooking.hours,
        totalAmount: newBooking.totalAmount,
        status: "sent",
        createdAt: new Date().toISOString()
      };
      if (newBooking.phoneNumber) {
        emailPayload.phoneNumber = newBooking.phoneNumber;
      }

      const newEmailLog: EmailLog = {
        id: mailId,
        recipient: clientEmail,
        clientName: newBooking.clientName,
        ...(newBooking.phoneNumber ? { phoneNumber: newBooking.phoneNumber } : {}),
        subject: String(emailPayload.subject),
        body: String(emailPayload.body),
        type: "confirmation",
        timestamp: String(emailPayload.createdAt),
        status: "sent",
        bookingId: newBooking.id,
        hours: newBooking.hours,
        totalAmount: newBooking.totalAmount
      };
      setEmailLogs((prev) => [newEmailLog, ...prev.filter((l) => l.id !== mailId)]);

      await setDoc(doc(db, mailPath, mailId), emailPayload);
      showToast(`✓ Booking for "${newBooking.clientName}" confirmed!`, "success");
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
      await updateDoc(doc(db, bookingsPath, id), updateData);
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
      await updateDoc(doc(db, bookingsPath, id), updates);
      showToast("Booking updated in cloud.", "info");
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, bookingsPath);
    }
  };

  const handleDeleteBooking = async (id: string) => {
    const bookingsPath = "bookings";
    try {
      await deleteDoc(doc(db, bookingsPath, id));
      showToast("Booking permanently removed from Cloud Firestore.", "info");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, bookingsPath);
    }
  };

  const handleClearAllBookings = async () => {
    const bookingsPath = "bookings";
    try {
      for (const b of bookings) {
        await deleteDoc(doc(db, bookingsPath, b.id)).catch(() => {});
      }
      setBookings([]);
      localStorage.removeItem("jam_junction_bookings");
      showToast("All scheduled sessions cleared.", "info");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, bookingsPath);
    }
  };

  const handleClearAllLogs = async () => {
    const mailPath = "mail";
    try {
      for (const l of emailLogs) {
        await deleteDoc(doc(db, mailPath, l.id)).catch(() => {});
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
      await setDoc(doc(db, notesPath, newNote.id), newNote);
      showToast("✓ Scratchpad memo synced to Cloud Firestore.", "success");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, notesPath);
    }
  };

  const handleDeleteNote = async (id: string) => {
    const notesPath = "studio_notes";
    try {
      await deleteDoc(doc(db, notesPath, id));
      showToast("Memo removed from Cloud Firestore.", "info");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, notesPath);
    }
  };

  const handleUpdateNote = async (updatedNote: StudioNote) => {
    const notesPath = "studio_notes";
    try {
      await setDoc(doc(db, notesPath, updatedNote.id), updatedNote);
      showToast("Changes synced to Cloud Firestore across all devices.", "info");
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, notesPath);
    }
  };

  const handleSendEmailLog = async (log: EmailLog) => {
    setEmailLogs((current) => [log, ...current]);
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
    showToast(`📬 Timeline entry logged for ${log.clientName || log.recipient}`, "success");
  };

  // Loading state while verifying Firebase Auth session
  if (!authReady) {
    return (
      <div className="min-h-screen w-full bg-[#0A0A0A] text-white flex flex-col items-center justify-center gap-3 font-mono text-xs">
        <div className="h-6 w-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-gray-400">Verifying studio session...</span>
      </div>
    );
  }

  // Guard entire application behind Google Authentication Gate
  if (!currentUser) {
    return (
      <LoginPage
        externalError={authError}
        onLogin={(user) => {
          setCurrentUser(user);
          setAuthError(null);
          showToast(`Signed in as ${user.email}. Welcome to JAM JUNCTION.`, "success");
        }}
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

          {/* Right Lock Console */}
          <div className="flex items-center gap-2 justify-end text-xs font-mono shrink-0">
            <button
              onClick={handleLogout}
              className="bg-[#1C1C24]/90 hover:bg-red-950/40 border border-white/10 hover:border-red-500/40 text-gray-300 hover:text-red-300 px-2.5 sm:px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer font-bold transition-all duration-300 text-[11px] sm:text-xs"
              title="Sign out of studio console"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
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

          {/* TIMELINE TAB (Renamed from Log Timeline, placed before Revenue) */}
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

          {/* REVENUE TAB (Moved after Timeline, Rupee Icon) */}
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
              onSendEmailLog={handleSendEmailLog}
              userEmail={supervisorEmail}
              onNavigateTab={setActiveTab}
              bookings={bookings}
              onUpdateBookingStatus={handleUpdateBookingStatus}
              onUpdateBooking={handleUpdateBooking}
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

    </div>
  );
}

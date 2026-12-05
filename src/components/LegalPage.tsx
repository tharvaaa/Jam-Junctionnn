/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ShieldCheck, FileText, ArrowLeft, Disc3, Sun, Moon } from "lucide-react";
import InteractiveBackground from "./InteractiveBackground";
import { ALLOWED_ADMIN_EMAILS } from "../firebase";

interface LegalPageProps {
  type: "privacy" | "terms";
  onBack: () => void;
  onSwitchType: (type: "privacy" | "terms") => void;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
}

export default function LegalPage({
  type,
  onBack,
  onSwitchType,
  isDarkMode = false,
  onToggleDarkMode
}: LegalPageProps) {
  const isPrivacy = type === "privacy";

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col relative overflow-x-hidden font-sans transition-colors duration-200">
      <InteractiveBackground isDark={isDarkMode} />

      <header className="relative z-10 px-4 sm:px-8 py-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2.5 text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-400 transition-colors cursor-pointer"
        >
          <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 flex items-center justify-center">
            <Disc3 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          </div>
          <span className="text-sm sm:text-base font-extrabold uppercase tracking-[0.16em]">JAM JUNCTION</span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3 text-xs">
          <button
            type="button"
            onClick={() => onSwitchType(isPrivacy ? "terms" : "privacy")}
            className="text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 font-semibold underline underline-offset-2 cursor-pointer"
          >
            {isPrivacy ? "Terms of Service" : "Privacy Policy"}
          </button>

          {onToggleDarkMode && (
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="p-1.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-amber-300 cursor-pointer transition-colors"
            >
              {isDarkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          )}

          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to App</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-3xl w-full mx-auto px-4 py-8">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
              {isPrivacy ? <ShieldCheck className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {isPrivacy ? "Privacy Policy" : "Terms of Service"}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Last Updated: December 5, 2026 &bull; JAM JUNCTION Studio Operations Console
              </p>
            </div>
          </div>

          {isPrivacy ? (
            <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                This Privacy Policy describes how <strong className="text-slate-900 dark:text-white">JAM JUNCTION</strong> collects, uses,
                and protects information when authorized studio administrators access the studio dashboard.
              </p>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">1. Authorized Access &amp; Account Data</h2>
                <p>
                  Sign-in uses Google OAuth 2.0 restricted exclusively to authorized studio administrator email accounts (
                  {ALLOWED_ADMIN_EMAILS.map((email, idx) => (
                    <span key={email}>
                      <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs">{email}</code>
                      {idx < ALLOWED_ADMIN_EMAILS.length - 1 ? ", " : ""}
                    </span>
                  ))}
                  ). Only your verified email identity is checked to authorize access.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">2. Studio Booking &amp; Operational Data</h2>
                <p>
                  Data recorded in the console includes client or band names, contact phone numbers, booking dates,
                  time slots, duration, session types (Jam, Karaoke, Recording), rates, billing totals, advance payments, and internal
                  studio scratchpad memos.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">3. Gmail &amp; Google Calendar Permissions</h2>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    <strong className="text-slate-800 dark:text-slate-100">Gmail Send:</strong> Used strictly upon explicit booking confirmation
                    or report dispatch to email summaries to authorized studio email accounts. Existing inbox emails are never
                    read or stored.
                  </li>
                  <li>
                    <strong className="text-slate-800 dark:text-slate-100">Google Calendar Events:</strong> Used strictly upon explicit booking
                    confirmation to create session events and invite authorized studio email accounts. Unrelated calendar
                    events are never read or modified.
                  </li>
                  <li>
                    <strong className="text-slate-800 dark:text-slate-100">Google API Limited Use:</strong> Use and transfer of Google API data
                    strictly adheres to the Google API Services User Data Policy, including Limited Use requirements.
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">4. Security &amp; Retention</h2>
                <p>
                  Google OAuth access tokens are stored solely in browser memory during your active session and cleared on
                  sign-out. Studio records are stored in Cloud Firestore protected by access controls restricted to authorized studio accounts
                  and may be edited or deleted anytime from the dashboard.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">5. Contact</h2>
                <p>
                  Questions? Contact{" "}
                  <a href="mailto:narkhedeatharva2106@gmail.com" className="text-teal-700 dark:text-teal-400 font-medium underline">
                    narkhedeatharva2106@gmail.com
                  </a>{" "}
                  or{" "}
                  <a href="mailto:vinod.narkhede@gmail.com" className="text-teal-700 dark:text-teal-400 font-medium underline">
                    vinod.narkhede@gmail.com
                  </a>
                  .
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                By accessing or using the <strong className="text-slate-900 dark:text-white">JAM JUNCTION</strong> web application, you agree
                to these Terms of Service.
              </p>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">1. Authorized Access Only</h2>
                <p>
                  JAM JUNCTION is a private studio operations platform limited exclusively to authorized studio administrators (
                  {ALLOWED_ADMIN_EMAILS.map((email, idx) => (
                    <span key={email}>
                      <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs">{email}</code>
                      {idx < ALLOWED_ADMIN_EMAILS.length - 1 ? ", " : ""}
                    </span>
                  ))}
                  ).
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">2. Studio Records &amp; Accuracy</h2>
                <p>
                  Authorized administrators are responsible for verifying client/band names, contact numbers, session
                  schedules, rates, and live countdown timers recorded inside the dashboard.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">3. Google Workspace Dispatch</h2>
                <p>
                  Email notifications and Google Calendar events are triggered only after explicit confirmation in the
                  booking dialog. Access permissions may be revoked anytime via your Google Account settings.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">4. Service Availability &amp; Liability</h2>
                <p>
                  The service is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of
                  uninterrupted uptime. JAM JUNCTION is not liable for indirect or consequential damages resulting from
                  third-party API or network outages.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">5. Contact</h2>
                <p>
                  For questions about these Terms, contact{" "}
                  <a href="mailto:narkhedeatharva2106@gmail.com" className="text-teal-700 dark:text-teal-400 font-medium underline">
                    narkhedeatharva2106@gmail.com
                  </a>
                  .
                </p>
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

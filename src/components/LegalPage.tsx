/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ShieldCheck, FileText, ArrowLeft, Music } from "lucide-react";
import InteractiveBackground from "./InteractiveBackground";

interface LegalPageProps {
  type: "privacy" | "terms";
  onBack: () => void;
  onSwitchType: (type: "privacy" | "terms") => void;
}

export default function LegalPage({ type, onBack, onSwitchType }: LegalPageProps) {
  const isPrivacy = type === "privacy";

  return (
    <div className="min-h-screen w-full bg-[#0A0A0A] text-[#F5F5F7] flex flex-col relative overflow-x-hidden font-sans">
      <InteractiveBackground />

      <header className="relative z-10 px-4 sm:px-8 py-4 flex items-center justify-between border-b border-white/5 bg-black/50 backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-white hover:text-purple-300 transition-colors cursor-pointer"
        >
          <div className="h-8 w-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
            <Music className="h-4 w-4" />
          </div>
          <span className="text-sm sm:text-base font-black uppercase tracking-widest">JAM JUNCTION</span>
        </button>

        <div className="flex items-center gap-3 text-xs font-mono">
          <button
            type="button"
            onClick={() => onSwitchType(isPrivacy ? "terms" : "privacy")}
            className="text-purple-300 hover:text-white underline cursor-pointer"
          >
            {isPrivacy ? "Terms of Service" : "Privacy Policy"}
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to App</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-3xl w-full mx-auto px-4 py-8">
        <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-white/10 space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-white/10">
            <div className="h-10 w-10 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-300">
              {isPrivacy ? <ShieldCheck className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white">
                {isPrivacy ? "Privacy Policy" : "Terms of Service"}
              </h1>
              <p className="text-xs font-mono text-gray-400">
                Last Updated: December 4, 2026 &bull; JAM JUNCTION Studio Operations Console
              </p>
            </div>
          </div>

          {isPrivacy ? (
            <div className="space-y-4 text-sm text-gray-300 leading-relaxed">
              <p>
                This Privacy Policy describes how <strong>JAM JUNCTION</strong> collects, uses, and protects
                information when authorized studio owners access the studio dashboard.
              </p>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-white">1. Authorized Access &amp; Account Data</h2>
                <p>
                  Sign-in uses Google OAuth 2.0 restricted exclusively to authorized studio owner email accounts (
                  <code className="text-purple-300">narkhedeatharva2106@gmail.com</code> and{" "}
                  <code className="text-purple-300">vinod.narkhede@gmail.com</code>). Only your verified email identity
                  is checked to authorize access.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-white">2. Studio Booking &amp; Operational Data</h2>
                <p>
                  Data recorded in the console includes client or band names, contact phone numbers, booking dates,
                  time slots, duration, session types (Jam, Karaoke, Recording), rates, billing totals, and internal
                  studio scratchpad memos.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-white">3. Gmail &amp; Google Calendar Permissions</h2>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    <strong>Gmail Send:</strong> Used strictly upon explicit booking confirmation to email booking
                    summaries to the two authorized studio email accounts. Existing inbox emails are never read or stored.
                  </li>
                  <li>
                    <strong>Google Calendar Events:</strong> Used strictly upon explicit booking confirmation to create
                    session events and invite the two authorized studio email accounts. Unrelated calendar events are never
                    read or modified.
                  </li>
                  <li>
                    <strong>Google API Limited Use:</strong> Use and transfer of Google API data strictly adheres to the
                    Google API Services User Data Policy, including Limited Use requirements.
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-white">4. Security &amp; Retention</h2>
                <p>
                  Google OAuth access tokens are stored solely in browser memory during your active session and cleared on
                  sign-out. Studio records are protected by access controls restricted to the two authorized owner accounts
                  and may be edited or deleted anytime from the dashboard.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-white">5. Contact</h2>
                <p>
                  Questions? Contact{" "}
                  <a href="mailto:narkhedeatharva2106@gmail.com" className="text-purple-300 underline">
                    narkhedeatharva2106@gmail.com
                  </a>{" "}
                  or{" "}
                  <a href="mailto:vinod.narkhede@gmail.com" className="text-purple-300 underline">
                    vinod.narkhede@gmail.com
                  </a>
                  .
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-4 text-sm text-gray-300 leading-relaxed">
              <p>
                By accessing or using the <strong>JAM JUNCTION</strong> web application, you agree to these Terms of Service.
              </p>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-white">1. Authorized Access Only</h2>
                <p>
                  JAM JUNCTION is a private studio operations platform limited exclusively to authorized studio owners (
                  <code className="text-purple-300">narkhedeatharva2106@gmail.com</code> and{" "}
                  <code className="text-purple-300">vinod.narkhede@gmail.com</code>).
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-white">2. Studio Records &amp; Accuracy</h2>
                <p>
                  Authorized administrators are responsible for verifying client/band names, contact numbers, session
                  schedules, rates, and live countdown timers recorded inside the dashboard.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-white">3. Google Workspace Dispatch</h2>
                <p>
                  Email notifications and Google Calendar events are triggered only after explicit confirmation in the
                  booking dialog. Access permissions may be revoked anytime via your Google Account settings.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-white">4. Service Availability &amp; Liability</h2>
                <p>
                  The service is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of
                  uninterrupted uptime. JAM JUNCTION is not liable for indirect or consequential damages resulting from
                  third-party API or network outages.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-bold text-white">5. Contact</h2>
                <p>
                  For questions about these Terms, contact{" "}
                  <a href="mailto:narkhedeatharva2106@gmail.com" className="text-purple-300 underline">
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

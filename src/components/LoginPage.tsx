/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ShieldCheck, AlertCircle, Loader2, Lock, ArrowRight } from "lucide-react";
import InteractiveBackground from "./InteractiveBackground";

interface LoginPageProps {
  onGoogleLogin: () => Promise<void>;
  onLoginLater: () => void;
  isLoading: boolean;
  error: string | null;
  onClearError: () => void;
  onNavigateLegal: (target: "privacy" | "terms") => void;
}

export default function LoginPage({
  onGoogleLogin,
  onLoginLater,
  isLoading,
  error,
  onClearError,
  onNavigateLegal
}: LoginPageProps) {
  return (
    <div className="min-h-screen text-[#F5F5F7] bg-[#0A0A0A] relative overflow-hidden font-sans selection:bg-purple-500/30 selection:text-white flex flex-col justify-between px-4 py-8">
      <InteractiveBackground />

      <div className="flex-1 flex items-center justify-center relative z-10">
        <div className="w-full max-w-md glass-panel-deep rounded-3xl p-7 sm:p-9 border border-white/15 shadow-2xl animate-fadeIn">
          {/* Brand Header */}
          <div className="text-center space-y-3 mb-8">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center shadow-inner shadow-purple-500/20">
              <Lock className="h-5 w-5 text-purple-300" />
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-[0.2em] text-white select-none drop-shadow-md">
                JAM JUNCTION
              </h1>
              <p className="text-xs font-mono uppercase tracking-[0.22em] text-purple-300/80">
                Owner Dashboard
              </p>
            </div>

            <p className="text-sm text-white/65 pt-1 leading-relaxed">
              Sign in with an authorized Google account to manage bookings, live schedules, and revenue analytics.
            </p>
          </div>

          {/* Error Feedback */}
          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-2xl bg-red-500/10 border border-red-400/35 text-red-200 text-xs flex items-start gap-2.5 animate-fadeIn"
            >
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{error}</div>
              <button
                type="button"
                onClick={onClearError}
                className="text-red-300/70 hover:text-white text-xs font-bold px-1 cursor-pointer transition-colors"
                aria-label="Dismiss error"
              >
                &times;
              </button>
            </div>
          )}

          {/* Google Sign-In Button */}
          <button
            type="button"
            onClick={onGoogleLogin}
            disabled={isLoading}
            className="w-full py-3.5 px-5 rounded-2xl bg-white hover:bg-white/95 active:scale-[0.99] disabled:opacity-65 disabled:cursor-not-allowed text-[#111118] font-bold text-sm flex items-center justify-center gap-3 shadow-lg shadow-black/40 hover:shadow-purple-500/20 transition-all duration-200 cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-purple-700" />
                <span>Verifying Google account...</span>
              </>
            ) : (
              <>
                <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>Sign in with Google</span>
              </>
            )}
          </button>

          {/* Login Later (Continue without auth) */}
          <button
            type="button"
            onClick={onLoginLater}
            disabled={isLoading}
            className="mt-3 w-full py-3 px-5 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-[0.99] disabled:opacity-50 border border-white/12 hover:border-purple-400/40 text-white/80 hover:text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer"
          >
            <span>Login Later</span>
            <ArrowRight className="h-3.5 w-3.5 text-purple-300" />
          </button>

          {/* Restricted Access Notice */}
          <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-center gap-2 text-[11px] font-mono text-white/50">
            <ShieldCheck className="h-3.5 w-3.5 text-purple-400 shrink-0" />
            <span>Google Sign-In restricted to authorized studio owners</span>
          </div>
        </div>
      </div>

      {/* Public Legal Links */}
      <footer className="relative z-10 pt-6 flex items-center justify-center gap-4 text-[11px] font-mono text-gray-500">
        <a
          href="/privacy.html"
          onClick={(e) => {
            e.preventDefault();
            onNavigateLegal("privacy");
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
            onNavigateLegal("terms");
          }}
          className="hover:text-purple-300 underline transition-colors"
        >
          Terms of Service
        </a>
      </footer>
    </div>
  );
}

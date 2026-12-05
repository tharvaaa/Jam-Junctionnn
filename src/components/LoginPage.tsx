/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from "react";
import { AlertCircle, Disc3 } from "lucide-react";
import InteractiveBackground from "./InteractiveBackground";

interface LoginPageProps {
  onGoogleLogin: () => Promise<void>;
  authError: string | null;
  onNavigateLegal: (target: "privacy" | "terms") => void;
}

export default function LoginPage({
  onGoogleLogin,
  authError,
  onNavigateLegal
}: LoginPageProps) {
  const [isLoading, setIsLoading] = useState(false);

  const handleSignIn = async () => {
    if (isLoading) return;
    setIsLoading(true);
    try {
      await onGoogleLogin();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen text-[#F5F5F7] bg-[#0A0A0A] relative overflow-hidden font-sans flex flex-col items-center justify-between px-4 py-8 selection:bg-purple-500/30 selection:text-white">
      <InteractiveBackground />

      <div className="flex-1 w-full flex items-center justify-center relative z-10">
        <div className="w-full max-w-md glass-panel rounded-3xl p-6 sm:p-8 border border-white/10 shadow-2xl space-y-6 animate-fadeIn">
          {/* Studio Brand Header */}
          <div className="text-center space-y-2.5">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-purple-600/30 via-pink-600/20 to-indigo-600/30 border border-purple-500/40 flex items-center justify-center shadow-lg shadow-purple-500/20">
              <Disc3 className="h-7 w-7 text-purple-300" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-widest text-white drop-shadow-md">
              JAM JUNCTION
            </h1>
            <p className="text-xs text-gray-400 font-mono">
              Studio Operations &amp; Booking Console
            </p>
          </div>

          {/* Error Feedback */}
          {authError && (
            <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-xs flex items-start gap-2.5 animate-fadeIn">
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{authError}</span>
            </div>
          )}

          {/* Official Styled Sign in with Google Button */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={isLoading}
              className="w-full h-12 px-4 rounded-xl bg-white hover:bg-gray-100 active:bg-gray-200 text-[#1f1f1f] font-medium text-sm border border-[#747775]/30 shadow-lg transition-all duration-200 flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <div className="h-4 w-4 border-2 border-[#1f1f1f] border-t-transparent rounded-full animate-spin" />
                  <span>Connecting Google Account...</span>
                </>
              ) : (
                <>
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="h-5 w-5 shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                  <span>Sign in with Google</span>
                </>
              )}
            </button>

            <p className="text-[11px] text-center text-gray-500 font-mono">
              Authorized studio accounts only.
            </p>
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

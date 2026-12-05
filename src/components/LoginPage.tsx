/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from "react";
import { Lock, ShieldAlert, Music, ShieldCheck } from "lucide-react";
import InteractiveBackground from "./InteractiveBackground";
import { loginWithGoogle, User } from "../firebase";

interface LoginPageProps {
  onLogin: (user: User) => void;
  externalError?: string | null;
}

export default function LoginPage({ onLogin, externalError }: LoginPageProps) {
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const displayedError = error || externalError;

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsLoading(true);

    try {
      const user = await loginWithGoogle();
      onLogin(user);
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      if (firebaseErr.code === "auth/popup-closed-by-user") {
        setError("Sign-in window was closed before completing authentication.");
      } else if (firebaseErr.code === "auth/cancelled-popup-request") {
        setError("Previous sign-in request was cancelled. Please try again.");
      } else {
        setError(firebaseErr.message || "Google authentication failed. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0B0B0F] text-[#F5F5F7] flex flex-col justify-between relative selection:bg-purple-500 selection:text-white overflow-hidden font-sans">
      <InteractiveBackground />

      {/* Top subtle bar */}
      <header className="relative z-10 px-6 py-6 flex items-center justify-between border-b border-white/5 bg-black/40 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white">
            <Music className="h-4 w-4 text-white" />
          </div>
          <span className="text-sm font-black uppercase tracking-wider text-white">
            JAM JUNCTION
          </span>
        </div>
      </header>

      {/* Main Authentication Card */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6 my-auto">
        <div className="w-full max-w-md">
          {/* Brand Heading */}
          <div className="text-center mb-8">
            <h1 className="text-4xl sm:text-5xl font-black uppercase tracking-widest text-white drop-shadow-lg select-none mb-2">
              JAM JUNCTION
            </h1>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-gray-300">
              <Lock className="h-3.5 w-3.5 text-purple-400" />
              <span>Authorized Studio Access</span>
            </div>
          </div>

          {/* Google Login Card */}
          <div className="bg-[#14141B]/95 backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-black/80 relative overflow-hidden transition-all duration-300 hover:border-purple-500/30">
            {/* Top accent glow */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 via-pink-500 to-indigo-500" />

            <div className="mb-6">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-purple-400" />
                <span>Google Authentication</span>
              </h2>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Sign in with an authorized studio Google account to manage bookings, live sessions, timelines, and revenue analytics.
              </p>
            </div>

            {/* Error Message */}
            {displayedError && (
              <div className="mb-5 p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs flex items-start gap-2.5 animate-fadeIn">
                <ShieldAlert className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{displayedError}</div>
              </div>
            )}

            {/* Sign in with Google Button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isLoading}
              className="w-full py-3.5 px-4 rounded-xl font-bold text-sm text-gray-900 bg-white hover:bg-gray-100 active:scale-[0.99] transition-all duration-200 shadow-lg shadow-white/10 flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <div className="h-4 w-4 border-2 border-gray-400 border-t-gray-900 rounded-full animate-spin" />
                  <span>Verifying Google Account...</span>
                </>
              ) : (
                <>
                  {/* Official Google G Icon */}
                  <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Sign in with Google</span>
                </>
              )}
            </button>

            <div className="mt-5 pt-4 border-t border-white/5 text-center">
              <p className="text-[11px] font-mono text-gray-500">
                Restricted to verified studio owner accounts only.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="relative z-10 px-6 py-4 text-center border-t border-white/5 bg-black/40 backdrop-blur-md">
        <p className="text-[11px] text-gray-500 font-mono">
          JAM JUNCTION &copy; {new Date().getFullYear()} &bull; Studio Operations Console
        </p>
      </footer>
    </div>
  );
}

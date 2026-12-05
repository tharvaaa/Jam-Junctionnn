/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { Lock, ShieldAlert, Music, ShieldCheck } from "lucide-react";
import InteractiveBackground from "./InteractiveBackground";
import { loginWithGoogle, preloadGoogleIdentityServices, User } from "../firebase";

interface LoginPageProps {
  onLogin: (user: User, accessToken: string | null) => void;
  externalError?: string | null;
  onOpenLegal?: (type: "privacy" | "terms") => void;
}

export default function LoginPage({ onLogin, externalError, onOpenLegal }: LoginPageProps) {
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const displayedError = error || externalError;

  useEffect(() => {
    preloadGoogleIdentityServices().catch(() => {});
  }, []);

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsLoading(true);

    try {
      const { user, accessToken } = await loginWithGoogle();
      onLogin(user, accessToken);
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setError(errObj.message || "Google authentication failed. Please try again.");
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
                Sign in with an authorized studio Google account to manage bookings, sync Gmail &amp; Google Calendar alerts, and track revenue.
              </p>
            </div>

            {/* Error Message */}
            {displayedError && (
              <div className="mb-5 p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs flex items-start gap-2.5 animate-fadeIn">
                <ShieldAlert className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{displayedError}</div>
              </div>
            )}

            {/* Official Sign in with Google Button */}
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
                  <svg className="h-5 w-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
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
      <footer className="relative z-10 px-6 py-4 text-center border-t border-white/5 bg-black/40 backdrop-blur-md space-y-1.5">
        <div className="flex items-center justify-center gap-4 text-[11px] font-mono">
          <a
            href="/privacy.html"
            onClick={(e) => {
              if (onOpenLegal) {
                e.preventDefault();
                onOpenLegal("privacy");
              }
            }}
            className="text-purple-300 hover:text-white underline transition-colors"
          >
            Privacy Policy
          </a>
          <span className="text-gray-600">&bull;</span>
          <a
            href="/terms.html"
            onClick={(e) => {
              if (onOpenLegal) {
                e.preventDefault();
                onOpenLegal("terms");
              }
            }}
            className="text-purple-300 hover:text-white underline transition-colors"
          >
            Terms of Service
          </a>
        </div>
        <p className="text-[11px] text-gray-500 font-mono">
          JAM JUNCTION &copy; {new Date().getFullYear()} &bull; Studio Operations Console
        </p>
      </footer>
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from "react";
import { AlertCircle, Disc3, Sun, Moon } from "lucide-react";
import InteractiveBackground from "./InteractiveBackground";

interface LoginPageProps {
  onGoogleLogin: () => Promise<void>;
  authError: string | null;
  onNavigateLegal: (target: "privacy" | "terms") => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

export default function LoginPage({
  onGoogleLogin,
  authError,
  onNavigateLegal,
  isDarkMode,
  onToggleDarkMode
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
    <div className="min-h-screen text-[#0F172A] dark:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0B1120] relative overflow-hidden font-sans flex flex-col items-center justify-between px-4 py-8 selection:bg-teal-100 selection:text-teal-900 dark:selection:bg-teal-900/60 dark:selection:text-teal-100 transition-colors duration-200">
      <InteractiveBackground isDark={isDarkMode} />

      {/* Top-right Dark Mode Toggle */}
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20">
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
          title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
          className="bg-white/90 hover:bg-slate-100 dark:bg-slate-900/90 dark:hover:bg-slate-800 backdrop-blur-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-amber-300 px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer font-semibold transition-colors text-xs shadow-sm"
        >
          {isDarkMode ? (
            <Sun className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Moon className="h-3.5 w-3.5 shrink-0 text-slate-600" />
          )}
          <span>{isDarkMode ? "Light" : "Dark"}</span>
        </button>
      </div>

      {/* ANIMATED MUSICAL INSTRUMENT SILHOUETTES & GENTLE SOUNDWAVE BACKDROP */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none select-none overflow-hidden z-[1]"
      >
        {/* 1. Electric Guitar Silhouette — Top Left */}
        <svg
          viewBox="0 0 180 180"
          fill="none"
          className="absolute top-[8%] left-[4%] sm:left-[8%] w-28 sm:w-40 md:w-48 text-teal-600/[0.13] dark:text-teal-400/[0.16] animate-instrument-float"
          style={{ animationDuration: "10.5s" }}
        >
          <g transform="rotate(-24 90 90)">
            {/* Headstock */}
            <path
              d="M84 12 L96 12 L99 30 L85 33 L82 28 Z"
              fill="currentColor"
            />
            <circle cx="81" cy="17" r="2.2" fill="currentColor" />
            <circle cx="81" cy="23" r="2.2" fill="currentColor" />
            <circle cx="99" cy="17" r="2.2" fill="currentColor" />
            <circle cx="99" cy="23" r="2.2" fill="currentColor" />
            {/* Neck */}
            <rect x="86.5" y="32" width="7" height="58" rx="2" fill="currentColor" />
            {/* Cutaway Electric Body */}
            <path
              d="M86 88 C74 86 64 95 66 108 C67 115 71 119 66 125 C58 134 59 152 72 160 C83 166 101 166 112 158 C123 149 124 134 115 123 C110 117 113 111 115 104 C117 94 109 84 101 88 C97 90 96 96 93 96 L87 96 Z"
              fill="currentColor"
            />
            {/* Pickups & Bridge */}
            <rect x="81" y="114" width="18" height="4.5" rx="2" fill="white" fillOpacity="0.45" />
            <rect x="81" y="128" width="18" height="4.5" rx="2" fill="white" fillOpacity="0.45" />
            <rect x="80" y="142" width="20" height="3.5" rx="1.5" fill="white" fillOpacity="0.4" />
            {/* Strings */}
            <line x1="88" y1="33" x2="88" y2="142" stroke="white" strokeOpacity="0.35" strokeWidth="0.9" />
            <line x1="90" y1="33" x2="90" y2="142" stroke="white" strokeOpacity="0.35" strokeWidth="0.9" />
            <line x1="92" y1="33" x2="92" y2="142" stroke="white" strokeOpacity="0.35" strokeWidth="0.9" />
          </g>
        </svg>

        {/* 2. Studio Condenser Microphone Silhouette — Top Right */}
        <svg
          viewBox="0 0 160 180"
          fill="none"
          className="absolute top-[10%] right-[4%] sm:right-[9%] w-24 sm:w-36 md:w-44 text-indigo-600/[0.12] dark:text-indigo-400/[0.18] animate-instrument-float-reverse"
          style={{ animationDuration: "11.5s", animationDelay: "-2s" }}
        >
          <g transform="rotate(14 80 90)">
            {/* Capsule */}
            <rect x="58" y="22" width="44" height="68" rx="22" fill="currentColor" />
            {/* Mesh grille lines */}
            <line x1="63" y1="40" x2="97" y2="40" stroke="white" strokeOpacity="0.4" strokeWidth="2" />
            <line x1="61" y1="50" x2="99" y2="50" stroke="white" strokeOpacity="0.4" strokeWidth="2" />
            <line x1="61" y1="60" x2="99" y2="60" stroke="white" strokeOpacity="0.4" strokeWidth="2" />
            <line x1="63" y1="70" x2="97" y2="70" stroke="white" strokeOpacity="0.4" strokeWidth="2" />
            {/* Shock mount cradle */}
            <path
              d="M46 66 C46 92 60 108 80 108 C100 108 114 92 114 66"
              stroke="currentColor"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Stand & Base */}
            <rect x="76.5" y="108" width="7" height="38" rx="3" fill="currentColor" />
            <ellipse cx="80" cy="150" rx="30" ry="7.5" fill="currentColor" />
          </g>
        </svg>

        {/* 3. Spinning Studio Vinyl Disc — Mid Left */}
        <svg
          viewBox="0 0 140 140"
          fill="none"
          className="hidden sm:block absolute top-[46%] left-[3%] lg:left-[10%] w-24 md:w-32 text-slate-600/[0.11] dark:text-teal-300/[0.13] animate-vinyl-spin"
        >
          <circle cx="70" cy="70" r="62" fill="currentColor" />
          <circle cx="70" cy="70" r="50" stroke="white" strokeOpacity="0.35" strokeWidth="1.2" />
          <circle cx="70" cy="70" r="40" stroke="white" strokeOpacity="0.3" strokeWidth="1.2" />
          <circle cx="70" cy="70" r="30" stroke="white" strokeOpacity="0.3" strokeWidth="1.2" />
          <circle cx="70" cy="70" r="19" fill="white" fillOpacity="0.35" />
          <circle cx="70" cy="70" r="5" fill="currentColor" />
          {/* Subtle reflection arc so rotation is visible */}
          <path
            d="M36 32 A52 52 0 0 1 88 22"
            stroke="white"
            strokeOpacity="0.55"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>

        {/* 4. Piano / Synthesizer Keyboard Silhouette — Bottom Left */}
        <svg
          viewBox="0 0 210 110"
          fill="none"
          className="absolute bottom-[13%] left-[3%] sm:left-[8%] w-36 sm:w-48 md:w-56 text-teal-700/[0.12] dark:text-teal-400/[0.15] animate-instrument-float-reverse"
          style={{ animationDuration: "12s", animationDelay: "-3.5s" }}
        >
          <g transform="rotate(-7 105 55)">
            <rect x="12" y="18" width="186" height="74" rx="12" fill="currentColor" />
            {/* White key dividers */}
            <rect x="22" y="34" width="166" height="48" rx="6" fill="white" fillOpacity="0.38" />
            {[46, 70, 94, 118, 142, 166].map((x) => (
              <line
                key={x}
                x1={x}
                y1="34"
                x2={x}
                y2="82"
                stroke="currentColor"
                strokeWidth="2.5"
              />
            ))}
            {/* Black keys */}
            {[39, 63, 111, 135, 159].map((x) => (
              <rect
                key={x}
                x={x}
                y="34"
                width="13"
                height="28"
                rx="2.5"
                fill="currentColor"
              />
            ))}
            {/* Control knobs */}
            <circle cx="30" cy="26" r="3" fill="white" fillOpacity="0.45" />
            <circle cx="42" cy="26" r="3" fill="white" fillOpacity="0.45" />
            <rect x="150" y="23.5" width="32" height="5" rx="2.5" fill="white" fillOpacity="0.4" />
          </g>
        </svg>

        {/* 5. Acoustic Drum Kit & Cymbals Silhouette — Bottom Right */}
        <svg
          viewBox="0 0 210 160"
          fill="none"
          className="absolute bottom-[12%] right-[3%] sm:right-[7%] w-36 sm:w-48 md:w-56 text-slate-700/[0.12] dark:text-indigo-300/[0.16] animate-instrument-float"
          style={{ animationDuration: "11s", animationDelay: "-1.5s" }}
        >
          <g transform="rotate(6 105 80)">
            {/* Crash & Ride Cymbals */}
            <ellipse cx="44" cy="40" rx="28" ry="5.5" transform="rotate(-12 44 40)" fill="currentColor" />
            <rect x="42" y="42" width="4" height="86" rx="2" fill="currentColor" />
            <ellipse cx="166" cy="36" rx="30" ry="6" transform="rotate(11 166 36)" fill="currentColor" />
            <rect x="164" y="38" width="4" height="90" rx="2" fill="currentColor" />
            {/* Rack Toms */}
            <rect x="66" y="48" width="30" height="22" rx="6" fill="currentColor" />
            <rect x="112" y="48" width="30" height="22" rx="6" fill="currentColor" />
            {/* Bass Kick Drum */}
            <circle cx="104" cy="102" r="35" fill="currentColor" />
            <circle cx="104" cy="102" r="24" stroke="white" strokeOpacity="0.42" strokeWidth="2.5" />
            <circle cx="114" cy="110" r="6" fill="white" fillOpacity="0.35" />
            {/* Snare & Floor Tom */}
            <rect x="46" y="84" width="26" height="14" rx="4" fill="currentColor" />
            <rect x="138" y="82" width="28" height="34" rx="6" fill="currentColor" />
          </g>
        </svg>

        {/* 6. Floating Musical Notes Accent — Mid Right */}
        <svg
          viewBox="0 0 90 90"
          fill="none"
          className="hidden md:block absolute top-[44%] right-[11%] w-16 text-teal-600/[0.16] dark:text-teal-300/[0.2] animate-instrument-float"
          style={{ animationDuration: "8.5s", animationDelay: "-4s" }}
        >
          <path
            d="M32 64 V24 L70 16 V56"
            stroke="currentColor"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="32" y1="34" x2="70" y2="26" stroke="currentColor" strokeWidth="4.5" />
          <ellipse cx="24" cy="65" rx="10" ry="7.5" transform="rotate(-18 24 65)" fill="currentColor" />
          <ellipse cx="62" cy="57" rx="10" ry="7.5" transform="rotate(-18 62 57)" fill="currentColor" />
        </svg>

        {/* 7. Gentle Flowing Dual-Layer Soundwave Ribbon across lower backdrop */}
        <div className="absolute inset-x-0 bottom-0 h-44 sm:h-52 overflow-hidden">
          {/* Primary wave (200% width seamless tile) */}
          <svg
            viewBox="0 0 1440 200"
            preserveAspectRatio="none"
            className="absolute bottom-0 left-0 w-[200%] h-full text-teal-500/[0.11] dark:text-teal-400/[0.14] animate-soundwave-drift"
          >
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              d="M0,110 C120,55 240,165 360,110 C480,55 600,165 720,110 C840,55 960,165 1080,110 C1200,55 1320,165 1440,110"
            />
            <path
              fill="currentColor"
              fillOpacity="0.35"
              d="M0,130 C120,80 240,175 360,130 C480,80 600,175 720,130 C840,80 960,175 1080,130 C1200,80 1320,175 1440,130 L1440,200 L0,200 Z"
            />
          </svg>

          {/* Secondary harmonic wave (slower phase) */}
          <svg
            viewBox="0 0 1440 200"
            preserveAspectRatio="none"
            className="absolute bottom-0 left-0 w-[200%] h-full text-indigo-500/[0.09] dark:text-indigo-400/[0.14] animate-soundwave-drift-slow"
          >
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              d="M0,95 C180,155 360,35 540,95 C720,155 900,35 1080,95 C1260,155 1350,55 1440,95"
            />
            <path
              fill="currentColor"
              fillOpacity="0.28"
              d="M0,148 C180,108 360,188 540,148 C720,108 900,188 1080,148 C1260,108 1350,178 1440,148 L1440,200 L0,200 Z"
            />
          </svg>
        </div>
      </div>

      {/* CENTERED LOGIN CARD */}
      <div className="flex-1 w-full flex items-center justify-center relative z-10">
        <div className="w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-3xl p-7 sm:p-9 border border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-900/5 dark:shadow-black/40 space-y-6 animate-fadeIn">
          {/* Studio Brand Header */}
          <div className="text-center space-y-2.5">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 flex items-center justify-center shadow-sm">
              <Disc3 className="h-7 w-7 text-teal-600 dark:text-teal-400 animate-vinyl-spin" style={{ animationDuration: "18s" }} />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-[0.16em] text-slate-900 dark:text-white">
              JAM JUNCTION
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Studio Operations &amp; Booking Console
            </p>

            {/* Subtle 5-bar studio equalizer divider */}
            <div className="flex items-end justify-center gap-1 h-4 pt-1" aria-hidden="true">
              {[
                { h: "60%", delay: "0s" },
                { h: "95%", delay: "0.25s" },
                { h: "75%", delay: "0.5s" },
                { h: "100%", delay: "0.15s" },
                { h: "55%", delay: "0.4s" }
              ].map((bar, idx) => (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-teal-500/70 dark:bg-teal-400/80 animate-eq-pulse"
                  style={{ height: bar.h, animationDelay: bar.delay }}
                />
              ))}
            </div>
          </div>

          {/* Error Feedback */}
          {authError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5 animate-fadeIn">
              <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{authError}</span>
            </div>
          )}

          {/* Official Styled Sign in with Google Button */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={isLoading}
              className="w-full h-12 px-4 rounded-xl bg-white hover:bg-slate-50 active:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700/90 dark:active:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-sm border border-slate-300 dark:border-slate-700 shadow-sm hover:shadow transition-all duration-150 flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <div className="h-4 w-4 border-2 border-teal-600 dark:border-teal-400 border-t-transparent rounded-full animate-spin" />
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

            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
              Authorized studio accounts only.
            </p>
          </div>
        </div>
      </div>

      {/* Public Legal Links */}
      <footer className="relative z-10 pt-6 flex items-center justify-center gap-4 text-xs text-slate-500 dark:text-slate-400">
        <a
          href="/privacy.html"
          onClick={(e) => {
            e.preventDefault();
            onNavigateLegal("privacy");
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
            onNavigateLegal("terms");
          }}
          className="hover:text-teal-700 dark:hover:text-teal-400 underline underline-offset-2 transition-colors"
        >
          Terms of Service
        </a>
      </footer>
    </div>
  );
}

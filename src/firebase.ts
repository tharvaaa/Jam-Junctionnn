/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from "firebase/analytics";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
  User
} from "firebase/auth";
import {
  getFirestore,
  doc,
  getDocFromServer,
  collection,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  addDoc,
  getDocs,
  query,
  limit,
  serverTimestamp,
  Timestamp
} from "firebase/firestore";
import appletOAuthConfig from "../firebase-applet-config.json";

interface GoogleTokenResponse {
  access_token?: string;
  scope?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClientConfig {
  client_id: string;
  scope: string;
  include_granted_scopes?: boolean;
  prompt?: string;
  hint?: string;
  callback: (response: GoogleTokenResponse) => void;
  error_callback?: (error: { type?: string; message?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: GoogleTokenClientConfig) => {
            requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void;
          };
        };
      };
    };
  }
}

export interface GoogleLoginResult {
  user: User | null;
  email: string;
  accessToken: string | null;
  cloudSynced: boolean;
  firebaseNotice?: string;
}

// Your web app's Firebase configuration (jam-junction-a1a99)
const firebaseConfig = {
  apiKey: "AIzaSyDG6UNnnw-FS_nawQznI68ZvoBUV-HJD-g",
  authDomain: "jam-junction-a1a99.firebaseapp.com",
  databaseURL: "https://jam-junction-a1a99-default-rtdb.firebaseio.com",
  projectId: "jam-junction-a1a99",
  storageBucket: "jam-junction-a1a99.firebasestorage.app",
  messagingSenderId: "966039032678",
  appId: "1:966039032678:web:31828c379b7d072a5c2ea7",
  measurementId: "G-2QHE8XVPL8"
};

// Initialize Firebase
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app);
export const auth = getAuth(app);

// Safely initialize Firebase Analytics in supported browser contexts
export let analytics: Analytics | null = null;
if (typeof window !== "undefined") {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      // Analytics optional in restricted environments
    });
}

// Authorized studio admin email allowlist
export const ADMIN_EMAIL = "narkhedeatharva2106@gmail.com";
export const ALLOWED_ADMIN_EMAILS = [
  "narkhedeatharva2106@gmail.com",
  "vinod.narkhede@gmail.com",
  "rahul_bobde@hotmail.com",
  "atharvanarkhede71@gmail.com"
] as const;

// Google Workspace scopes required for sending booking/analytics emails and creating calendar events
export const WORKSPACE_SCOPES = [
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/calendar.events"
] as const;

const GOOGLE_LOGIN_SCOPES = [
  "openid",
  "email",
  "profile",
  ...WORKSPACE_SCOPES
].join(" ");

export function isAllowedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return ALLOWED_ADMIN_EMAILS.some((allowed) => allowed.toLowerCase() === normalized);
}

// In-memory cache ONLY for Google Workspace OAuth access token (never localStorage/sessionStorage)
let cachedWorkspaceToken: string | null = null;

export function getCachedWorkspaceToken(): string | null {
  return cachedWorkspaceToken;
}

export function clearCachedWorkspaceToken(): void {
  cachedWorkspaceToken = null;
}

// Error Handling Specification
export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write"
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

// Helper to normalize Firestore Timestamp or string into ISO timestamp string
export function normalizeTimestamp(val: unknown, fallback?: string): string {
  if (!val) return fallback || new Date().toISOString();
  if (typeof val === "string") return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (
    typeof val === "object" &&
    val !== null &&
    "toDate" in val &&
    typeof (val as { toDate?: unknown }).toDate === "function"
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return fallback || new Date().toISOString();
    }
  }
  if (
    typeof val === "object" &&
    val !== null &&
    "seconds" in val &&
    typeof (val as { seconds?: unknown }).seconds === "number"
  ) {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return fallback || new Date().toISOString();
}

// Startup connection verification
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration: client is offline.");
      return false;
    }
    return true;
  }
}

// Load Google Identity Services as fallback for Workspace OAuth if preview domain isn't added to Firebase Auth yet
export function preloadGoogleIdentityServices(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser environment required."));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );

    const startedAt = Date.now();
    const waitForGlobal = () => {
      if (window.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      if (Date.now() - startedAt > 8000) {
        reject(new Error("Google Sign-In failed to load. Please refresh and try again."));
        return;
      }
      setTimeout(waitForGlobal, 50);
    };

    if (existingScript) {
      waitForGlobal();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => waitForGlobal();
    script.onerror = () => reject(new Error("Unable to load Google Sign-In script."));
    document.head.appendChild(script);
  });
}

async function requestDirectGoogleToken(options?: {
  prompt?: string;
  hint?: string;
}): Promise<string> {
  if (!window.google?.accounts?.oauth2) {
    await preloadGoogleIdentityServices();
  }

  const oauth2 = window.google?.accounts?.oauth2;
  const clientId = (appletOAuthConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!oauth2 || !clientId) {
    throw new Error("Google OAuth client is not configured.");
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_LOGIN_SCOPES,
      include_granted_scopes: true,
      prompt: options?.prompt ?? "select_account",
      hint: options?.hint,
      callback: (response) => {
        if (response.error) {
          reject(new Error(response.error_description || response.error));
          return;
        }
        if (!response.access_token) {
          reject(new Error("Google Sign-In did not return an access token."));
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (err) => {
        if (err?.type === "popup_closed") {
          reject(new Error("Sign-in window was closed before completing authentication."));
        } else if (err?.type === "popup_failed_to_open") {
          reject(new Error("Google sign-in popup was blocked. Please allow popups and try again."));
        } else {
          reject(new Error(err?.message || "Google authentication failed. Please try again."));
        }
      }
    });

    client.requestAccessToken({
      prompt: options?.prompt ?? "select_account",
      ...(options?.hint ? { hint: options.hint } : {})
    });
  });
}

async function fetchGoogleUserInfo(accessToken: string): Promise<{
  email?: string;
  email_verified?: boolean;
}> {
  const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!res.ok) {
    throw new Error("Could not verify your Google account email.");
  }
  return res.json();
}

function getFirebaseErrorMessage(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";
  const msg = err instanceof Error ? err.message : String(err);

  if (code === "auth/unauthorized-domain") {
    const host = typeof window !== "undefined" ? window.location.hostname : "this domain";
    return `Domain "${host}" is not added under Firebase Console (jam-junction-a1a99) → Authentication → Settings → Authorized domains.`;
  }
  if (code === "auth/operation-not-allowed") {
    return "Google Sign-In is not enabled yet in Firebase Console (jam-junction-a1a99) → Authentication → Sign-in method.";
  }
  return msg || "Firebase authentication failed.";
}

/**
 * Primary Google Auth login flow against jam-junction-a1a99:
 * 1. Uses Firebase signInWithPopup with Gmail & Calendar Workspace scopes for native Firebase Auth + Firestore access.
 * 2. If the current preview domain is not yet added under jam-junction-a1a99 Authorized Domains,
 *    falls back cleanly to Google Identity Services OAuth + signInWithCredential.
 */
export async function loginWithGoogle(): Promise<GoogleLoginResult> {
  const provider = new GoogleAuthProvider();
  WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const cred = await signInWithPopup(auth, provider);
    const oauthCred = GoogleAuthProvider.credentialFromResult(cred);

    if (!isAllowedAdminEmail(cred.user.email) || !cred.user.emailVerified) {
      const rejectedEmail = cred.user.email || "Unknown account";
      cachedWorkspaceToken = null;
      await signOut(auth).catch(() => {});
      throw new Error(
        `Access Denied: "${rejectedEmail}" is not authorized to access JAM JUNCTION.`
      );
    }

    cachedWorkspaceToken = oauthCred?.accessToken || null;
    return {
      user: cred.user,
      email: cred.user.email || ADMIN_EMAIL,
      accessToken: cachedWorkspaceToken,
      cloudSynced: true
    };
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith("Access Denied:")) {
      throw err;
    }

    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";

    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      throw new Error("Sign-in window was closed before completing authentication.");
    }
    if (code === "auth/popup-blocked") {
      throw new Error("Google sign-in popup was blocked. Please allow popups and try again.");
    }

    // Fallback to GIS OAuth token flow if preview domain isn't authorized on jam-junction-a1a99 yet
    const hasGisClient = !!(appletOAuthConfig as { oAuthClientId?: string }).oAuthClientId;
    if (
      hasGisClient &&
      (code === "auth/unauthorized-domain" || code === "auth/operation-not-allowed")
    ) {
      const accessToken = await requestDirectGoogleToken({ prompt: "select_account" });
      const profile = await fetchGoogleUserInfo(accessToken);

      if (!profile.email || !isAllowedAdminEmail(profile.email) || !profile.email_verified) {
        cachedWorkspaceToken = null;
        await signOut(auth).catch(() => {});
        throw new Error(
          `Access Denied: "${profile.email || "Unknown account"}" is not authorized to access JAM JUNCTION.`
        );
      }

      cachedWorkspaceToken = accessToken;

      try {
        const credential = GoogleAuthProvider.credential(null, accessToken);
        const cred = await signInWithCredential(auth, credential);
        return {
          user: cred.user,
          email: cred.user.email || profile.email,
          accessToken: cachedWorkspaceToken,
          cloudSynced: true
        };
      } catch {
        return {
          user: null,
          email: profile.email,
          accessToken: cachedWorkspaceToken,
          cloudSynced: true
        };
      }
    }

    throw new Error(getFirebaseErrorMessage(err));
  }
}

export async function refreshWorkspaceAccessToken(hintEmail?: string): Promise<string> {
  const currentEmail = hintEmail || auth.currentUser?.email || undefined;
  const provider = new GoogleAuthProvider();
  WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({
    prompt: "select_account",
    ...(currentEmail ? { login_hint: currentEmail } : {})
  });

  try {
    const cred = await signInWithPopup(auth, provider);
    const oauthCred = GoogleAuthProvider.credentialFromResult(cred);

    if (!isAllowedAdminEmail(cred.user.email) || !cred.user.emailVerified) {
      cachedWorkspaceToken = null;
      await signOut(auth).catch(() => {});
      throw new Error(
        `Access Denied: "${cred.user.email || "Unknown account"}" is not authorized for JAM JUNCTION.`
      );
    }

    if (oauthCred?.accessToken) {
      cachedWorkspaceToken = oauthCred.accessToken;
      return cachedWorkspaceToken;
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith("Access Denied:")) {
      throw err;
    }
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      throw new Error("Google permission window was closed before completing authorization.");
    }
  }

  // Fallback to GIS token client
  const accessToken = await requestDirectGoogleToken({
    prompt: "select_account",
    hint: currentEmail
  });
  const profile = await fetchGoogleUserInfo(accessToken);

  if (!isAllowedAdminEmail(profile.email) || !profile.email_verified) {
    cachedWorkspaceToken = null;
    throw new Error(
      `Access Denied: "${profile.email || "Unknown account"}" is not authorized for JAM JUNCTION.`
    );
  }

  const credential = GoogleAuthProvider.credential(null, accessToken);
  await signInWithCredential(auth, credential).catch(() => {});

  cachedWorkspaceToken = accessToken;
  return cachedWorkspaceToken;
}

export async function logoutAdmin(): Promise<void> {
  cachedWorkspaceToken = null;
  await signOut(auth).catch(() => {});
}

export type { User };

export {
  onAuthStateChanged,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  addDoc,
  getDocs,
  query,
  limit,
  serverTimestamp,
  Timestamp
};

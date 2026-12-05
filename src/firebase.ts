/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from "firebase/app";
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
  limit
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClientConfig {
  client_id: string;
  scope: string;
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

// Initialize Firebase App
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// CRITICAL: Initialize Firestore with firestoreDatabaseId as specified in Firebase guidelines
const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  "ai-studio-jamjunctionstudi-02df0367-2eb5-4b0d-a2ff-38334560903c";
export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);

// Authorized studio admin email allowlist
export const ADMIN_EMAIL = "narkhedeatharva2106@gmail.com";
export const ALLOWED_ADMIN_EMAILS = [
  "narkhedeatharva2106@gmail.com",
  "vinod.narkhede@gmail.com"
] as const;

// Google Workspace scopes required for sending booking emails and creating calendar events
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

// Error Handling Specification as required by Firebase skill
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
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

export function logFirestoreError(error: unknown, operationType: OperationType, path: string | null): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.warn('Firestore Error:', errInfo.operationType, errInfo.path, errInfo.error);
  return errInfo;
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

// Startup connection verification
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration: client is offline.");
      return false;
    }
    return true;
  }
}

// Load Google Identity Services directly (bypasses Firebase authDomain/popup handler)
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
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!oauth2 || !clientId) {
    throw new Error("Google OAuth client is not configured.");
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_LOGIN_SCOPES,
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

export async function loginWithGoogle(): Promise<{ user: User; accessToken: string | null }> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const cred = await signInWithPopup(auth, provider);

    if (!isAllowedAdminEmail(cred.user.email) || !cred.user.emailVerified) {
      const rejectedEmail = cred.user.email || "Unknown account";
      cachedWorkspaceToken = null;
      await signOut(auth).catch(() => {});
      throw new Error(
        `Access Denied: "${rejectedEmail}" is not authorized to access JAM JUNCTION.`
      );
    }

    return { user: cred.user, accessToken: cachedWorkspaceToken };
  } catch (err: unknown) {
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

    // Fallback to Google Identity Services direct token flow when Firebase popup handler cannot run on this origin
    if (
      code === "auth/unauthorized-domain" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      try {
        const accessToken = await requestDirectGoogleToken({ prompt: "select_account" });
        const profile = await fetchGoogleUserInfo(accessToken);

        if (!isAllowedAdminEmail(profile.email) || !profile.email_verified) {
          cachedWorkspaceToken = null;
          await signOut(auth).catch(() => {});
          throw new Error(
            `Access Denied: "${profile.email || "Unknown account"}" is not authorized to access JAM JUNCTION.`
          );
        }

        const credential = GoogleAuthProvider.credential(null, accessToken);
        const cred = await signInWithCredential(auth, credential);

        if (!isAllowedAdminEmail(cred.user.email) || !cred.user.emailVerified) {
          cachedWorkspaceToken = null;
          await signOut(auth).catch(() => {});
          throw new Error(
            `Access Denied: "${cred.user.email || "Unknown account"}" is not authorized to access JAM JUNCTION.`
          );
        }

        cachedWorkspaceToken = accessToken;
        return { user: cred.user, accessToken: cachedWorkspaceToken };
      } catch (fallbackErr: unknown) {
        if (fallbackErr instanceof Error && fallbackErr.message.startsWith("Access Denied:")) {
          throw fallbackErr;
        }
        const host = typeof window !== "undefined" ? window.location.hostname : "this domain";
        throw new Error(
          `This preview domain (${host}) is not authorized in your Firebase project yet. Add it under Firebase Console → Authentication → Settings → Authorized domains, or click "Login Later" to continue.`
        );
      }
    }

    if (code === "auth/configuration-not-found" || code === "auth/operation-not-allowed") {
      throw new Error(
        'Google Sign-In is not enabled in the Firebase project yet. Enable it in Firebase Console → Authentication → Sign-in method, or click "Login Later" to continue.'
      );
    }
    if (code === "auth/invalid-api-key" || code === "auth/api-key-not-valid.-please-pass-a-valid-api-key.") {
      throw new Error(
        'Firebase API key is invalid or restricted for this domain. Check firebase-applet-config.json or click "Login Later" to continue.'
      );
    }
    if (code === "auth/network-request-failed") {
      throw new Error("Network error while contacting Google Sign-In. Please check your connection or click \"Login Later\".");
    }
    if (code === "auth/internal-error") {
      throw new Error("Google authentication could not complete in this browser frame. Allow popups/third-party cookies or click \"Login Later\".");
    }

    if (err instanceof Error) {
      throw err;
    }
    throw new Error("Google authentication failed. Please try again.");
  }
}

export async function refreshWorkspaceAccessToken(): Promise<string> {
  const currentEmail = auth.currentUser?.email || undefined;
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
  await signOut(auth);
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
  limit
};

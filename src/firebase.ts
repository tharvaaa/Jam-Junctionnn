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

const resolvedFirebaseConfig = {
  ...firebaseConfig,
  apiKey:
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_FIREBASE_API_KEY ||
    firebaseConfig.apiKey
};

// Initialize Firebase App
const app = getApps().length === 0 ? initializeApp(resolvedFirebaseConfig) : getApp();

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
  "vinod.narkhede@gmail.com",
  "rahul_bobde@hotmail.com",
  "atharvanarkhede71@gmail.com"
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

// Load Google Identity Services directly (bypasses Firebase authDomain popup restrictions)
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

  if (
    code.includes("api-key-not-valid") ||
    msg.toLowerCase().includes("api key expired") ||
    msg.toLowerCase().includes("api_key_invalid")
  ) {
    return "Firebase API key for project gen-lang-client-0723380216 has expired. Renew the browser API key in Google Cloud Console to re-enable Firestore cloud sync.";
  }
  if (code === "auth/unauthorized-domain") {
    const host = typeof window !== "undefined" ? window.location.hostname : "this domain";
    return `Domain "${host}" is not added under Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  return msg || "Firebase cloud sync could not connect.";
}

/**
 * Primary Google Auth login flow:
 * 1. Opens Google Identity Services OAuth popup directly on the user click (never blocked by chained awaits)
 *    with Gmail + Google Calendar scopes so both studio owners get immediate Workspace sync.
 * 2. Verifies the returned Google account email against ALLOWED_ADMIN_EMAILS via Google UserInfo.
 * 3. Exchanges the Google access token with Firebase Auth (signInWithCredential) to enable real-time Firestore sync.
 *    If Firebase Auth fails (e.g., expired project API key), the verified owner still signs in with Gmail/Calendar
 *    active and receives a clear notice about renewing the Firebase API key.
 */
export async function loginWithGoogle(): Promise<GoogleLoginResult> {
  const hasGisClient = !!(firebaseConfig as { oAuthClientId?: string }).oAuthClientId;

  if (hasGisClient) {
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

      if (!isAllowedAdminEmail(cred.user.email) || !cred.user.emailVerified) {
        cachedWorkspaceToken = null;
        await signOut(auth).catch(() => {});
        throw new Error(
          `Access Denied: "${cred.user.email || "Unknown account"}" is not authorized to access JAM JUNCTION.`
        );
      }

      return {
        user: cred.user,
        email: cred.user.email || profile.email,
        accessToken: cachedWorkspaceToken,
        cloudSynced: true
      };
    } catch (firebaseErr: unknown) {
      if (firebaseErr instanceof Error && firebaseErr.message.startsWith("Access Denied:")) {
        throw firebaseErr;
      }
      console.warn("Firebase Auth credential exchange warning:", firebaseErr);
      return {
        user: null,
        email: profile.email,
        accessToken: cachedWorkspaceToken,
        cloudSynced: false,
        firebaseNotice: getFirebaseErrorMessage(firebaseErr)
      };
    }
  }

  // Fallback to Firebase signInWithPopup with Workspace scopes if no GIS OAuth client ID is configured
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
    throw new Error(getFirebaseErrorMessage(err));
  }
}

export async function refreshWorkspaceAccessToken(hintEmail?: string): Promise<string> {
  const currentEmail = hintEmail || auth.currentUser?.email || undefined;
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
  limit
};

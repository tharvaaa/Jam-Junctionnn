/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from "firebase/app";
import { 
  getAuth, 
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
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

// Google Authentication Helper (Restricted to Allowlisted Studio Admins + Workspace Scopes)
const googleProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => googleProvider.addScope(scope));
googleProvider.setCustomParameters({
  prompt: "select_account"
});

export async function loginWithGoogle(): Promise<void> {
  await signInWithRedirect(auth, googleProvider);
}

export async function completeGoogleRedirectLogin(): Promise<{ user: User; accessToken: string | null } | null> {
  const cred = await getRedirectResult(auth);
  if (!cred) {
    return null;
  }

  const email = cred.user.email;
  if (!isAllowedAdminEmail(email) || !cred.user.emailVerified) {
    cachedWorkspaceToken = null;
    await signOut(auth);
    throw new Error(
      `Access Denied: "${email || "Unknown account"}" is not authorized to access JAM JUNCTION.`
    );
  }

  const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
  if (oauthCred?.accessToken) {
    cachedWorkspaceToken = oauthCred.accessToken;
  }

  return { user: cred.user, accessToken: cachedWorkspaceToken };
}

export async function refreshWorkspaceAccessToken(): Promise<string> {
  const cred = await signInWithPopup(auth, googleProvider);
  const email = cred.user.email;

  if (!isAllowedAdminEmail(email) || !cred.user.emailVerified) {
    cachedWorkspaceToken = null;
    await signOut(auth);
    throw new Error(
      `Access Denied: "${email || "Unknown account"}" is not authorized to access JAM JUNCTION.`
    );
  }

  const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
  if (!oauthCred?.accessToken) {
    throw new Error("Could not obtain Google Workspace access token. Please grant Gmail & Calendar permissions.");
  }
  cachedWorkspaceToken = oauthCred.accessToken;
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

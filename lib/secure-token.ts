"use client";

import { Capacitor, registerPlugin } from "@capacitor/core";

interface SecureTokenPlugin {
  get(): Promise<{ value?: string | null }>;
  set(options: { value: string }): Promise<void>;
  remove(): Promise<void>;
}

const SecureToken = registerPlugin<SecureTokenPlugin>("SecureToken");
const WEB_TOKEN_KEY = "gittok.auth.token.v1";

/**
 * The token lives in Android Keystore-backed storage in the APK, encrypted with
 * AES-GCM. The plain-static web build falls back to localStorage.
 */
export async function readStoredToken(): Promise<string | null> {
  if (Capacitor.isNativePlatform()) {
    const result = await SecureToken.get();
    return result.value ?? null;
  }
  try {
    return window.localStorage.getItem(WEB_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function writeStoredToken(token: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await SecureToken.set({ value: token });
    return;
  }
  window.localStorage.setItem(WEB_TOKEN_KEY, token);
}

export async function deleteStoredToken(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await SecureToken.remove();
    return;
  }
  window.localStorage.removeItem(WEB_TOKEN_KEY);
}

export function legacyWebTokenKey(): string {
  return WEB_TOKEN_KEY;
}

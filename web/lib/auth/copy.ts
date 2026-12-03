import { t } from "@/lib/data";
import type { Copy } from "@/lib/types";

// Error messages for the login flows, keyed like errorKey() in lib/auth/firebase.ts.
export const AUTH_ERROR_KEYS = ["cancelled", "popup", "email", "link", "network", "busy", "line", "generic"] as const;

export function authErrors(copy: Copy): Record<string, string> {
  return Object.fromEntries(AUTH_ERROR_KEYS.map((k) => [k, t(copy, `auth_err_${k}`)]));
}

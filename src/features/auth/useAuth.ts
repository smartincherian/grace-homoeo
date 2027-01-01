import { useSyncExternalStore } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "../../lib/firebase";

type AuthState = { user: User | null; loading: boolean };

// One app-wide auth listener shared by every useAuth() caller (instead of one
// listener and one copy of the state per component).
let reported: AuthState | null = null;
let beforeReport: AuthState | null = null;
let listening = false;
const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  if (!listening) {
    listening = true;
    onAuthStateChanged(auth, (user) => {
      reported = { user, loading: false };
      listeners.forEach((l) => l());
    });
  }
  return () => listeners.delete(onChange);
}

function getSnapshot(): AuthState {
  if (reported) return reported;
  // Until auth reports, start from the current user so a newly mounted
  // component (e.g. OwnerOnly) doesn't see a signed-out first render and
  // redirect. Cached so the snapshot is stable between renders.
  const user = auth.currentUser;
  if (!beforeReport || beforeReport.user !== user) {
    beforeReport = { user, loading: !user };
  }
  return beforeReport;
}

export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, getSnapshot);
}

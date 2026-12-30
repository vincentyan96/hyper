// Cloud copy of a signed-in reader's holdings, watchlist and page choices: one Firestore document per
// account, users/<uid>, readable and writable only by that account (firestore.rules). Loaded on
// demand with the Firebase SDK.
import { type FieldValue, deleteField, doc, getDoc, getFirestore, serverTimestamp, setDoc } from "firebase/firestore/lite";

import { getAuthClient } from "@/lib/auth/firebase";
import { CHANGE_EVENT as HOLDINGS_EVENT, loadHoldings } from "@/lib/portfolio/store";
import { SETTINGS_EVENT } from "@/lib/settings";
import { type Saved, changes, isSynced, merge, readCloud } from "@/lib/sync/merge";
import { CHANGE_EVENT as WATCHLIST_EVENT } from "@/lib/watchlist/store";

/** what this device and the cloud last agreed on, and for which account */
const STATE_KEY = "cloud-sync-v1";
type State = { uid: string; base: Saved };

function readState(): State | null {
  try {
    const v = JSON.parse(localStorage.getItem(STATE_KEY) ?? "null") as State | null;
    return v && typeof v.uid === "string" && v.base && typeof v.base === "object" ? v : null;
  } catch {
    return null;
  }
}
const writeState = (s: State) => localStorage.setItem(STATE_KEY, JSON.stringify(s));

function readLocal(): Saved {
  loadHoldings(); // folds the former second list into the one that is synced
  const out: Saved = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && isSynced(key)) out[key] = localStorage.getItem(key) ?? "";
  }
  return out;
}

/** Bring this device to `next` and let the open page read it again. */
function writeLocal(from: Saved, next: Saved): void {
  const diff = Object.entries(changes(from, next));
  if (!diff.length) return;
  for (const [key, value] of diff) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  }
  for (const e of [HOLDINGS_EVENT, WATCHLIST_EVENT, SETTINGS_EVENT]) window.dispatchEvent(new Event(e));
}

function account() {
  const auth = getAuthClient();
  const user = auth?.currentUser;
  if (!auth || !user) throw new Error("sync/signed-out");
  return { user, ref: doc(getFirestore(auth.app), "users", user.uid) };
}

const toFields = (diff: Record<string, string | null>): Record<string, string | FieldValue> =>
  Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v ?? deleteField()]));

/** Read the cloud, settle both sides, and write back what only this device had. */
async function pullNow(): Promise<void> {
  const { user, ref } = account();
  const snap = await getDoc(ref);
  const cloud = readCloud(snap.data()?.data);
  // read after the network call: the reader may have changed something meanwhile
  const local = readLocal();
  const state = readState();
  // data left by another account is not this reader's: only the cloud's counts
  const next = state && state.uid !== user.uid ? cloud : merge(local, state?.base ?? null, cloud);
  const diff = changes(cloud, next);
  await setDoc(
    ref,
    {
      email: user.email ?? "",
      name: user.displayName ?? "",
      last_seen: serverTimestamp(),
      ...(!snap.exists() && { created_at: serverTimestamp() }),
      // left out when unchanged: merging an empty map would clear the stored one
      ...(Object.keys(diff).length > 0 && { data: toFields(diff) }),
    },
    { merge: true },
  );
  // a change made during the upload stays, and goes up with the next push
  const during = changes(local, readLocal());
  const settled = { ...next };
  for (const [k, v] of Object.entries(during)) {
    if (v === null) delete settled[k];
    else settled[k] = v;
  }
  writeLocal(readLocal(), settled);
  writeState({ uid: user.uid, base: next });
}

/** Send what changed on this device since the last sync. */
async function pushNow(): Promise<void> {
  const { user, ref } = account();
  const state = readState();
  if (!state || state.uid !== user.uid) return pullNow();
  const local = readLocal();
  const diff = changes(state.base, local);
  if (!Object.keys(diff).length) return;
  await setDoc(ref, { data: toFields(diff) }, { merge: true });
  writeState({ uid: user.uid, base: local });
}

// one at a time, so a push never overtakes the pull before it
let queue: Promise<void> = Promise.resolve();
function enqueue(job: () => Promise<void>): Promise<void> {
  const run = queue.then(job);
  queue = run.catch(() => {});
  return run;
}
export const pull = () => enqueue(pullNow);
export const push = () => enqueue(pushNow);

/** Before signing out: save the last changes, then clear this device, so the next person using it
 * sees nothing. Throws, and clears nothing, when the changes could not be saved. */
export function leave(): Promise<void> {
  return enqueue(async () => {
    await pushNow();
    writeLocal(readLocal(), {});
    localStorage.removeItem(STATE_KEY);
  });
}

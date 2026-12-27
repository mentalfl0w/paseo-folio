import { useSyncExternalStore } from "react";
import type { EditProposal } from "./reply-files";

const pending = new Map<string, EditProposal[]>();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setPendingReview(key: string, proposal?: EditProposal[]) {
  if (proposal) {
    if (pending.size >= 32 && !pending.has(key)) {
      const oldest = pending.keys().next().value;
      if (oldest) pending.delete(oldest);
    }
    pending.set(key, proposal);
  } else {
    pending.delete(key);
  }
  for (const listener of listeners) listener();
}

export function usePendingReview(key: string) {
  return useSyncExternalStore(subscribe, () => pending.get(key));
}

import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  const unsubscribe = onlineManager.subscribe(listener);
  // A browser transition need not change Query's cached value.
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
    unsubscribe();
  };
}

// During navigation Query can report a reconnect before Chromium is online.
const isOnline = () => onlineManager.isOnline() && navigator.onLine;

export function useOnline() {
  return useSyncExternalStore(subscribe, isOnline);
}

import { createStore } from "@tanstack/store";
import { useSyncExternalStore } from "react";

/** A store that remembers what it held when the page was written. */
export function createState<Value>(first: Value) {
  return Object.assign(createStore<Value>(first), { first });
}

/**
 * Reads a store. `useSelector` hydrates with the value of now, but the panels
 * come alive after the walk began: they start from the written page instead.
 */
export function useShared<Value, Part>(
  store: ReturnType<typeof createState<Value>>,
  select: (value: Value) => Part
): Part {
  return useSyncExternalStore(
    (listen) => {
      const { unsubscribe } = store.subscribe(listen);
      return unsubscribe;
    },
    () => select(store.state),
    () => select(store.first)
  );
}

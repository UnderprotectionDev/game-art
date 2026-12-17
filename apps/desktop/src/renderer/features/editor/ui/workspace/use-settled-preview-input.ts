import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import type { QueryKey } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useEffect, useEffectEvent } from "react";

/** Keep the live draft independent of the input admitted to the native query.
 * The preview query must let its native request settle even after unmounting. */
export function useSettledPreviewInput<Input>(
  input: Input | undefined,
  queryKey: QueryKey
) {
  const queries = useQueryClient();
  const fetches = useIsFetching({ queryKey });
  const store = useCreateStore({ input: fetches === 0 ? input : undefined });
  const settled = useSelector(store, (state) => state.input);
  const admit = useEffectEvent((next: Input | undefined) => {
    if (next === input && queries.isFetching({ queryKey }) === 0) {
      store.setState(() => ({ input: next }));
    }
  });
  useEffect(() => {
    const pending = input !== settled && fetches === 0;
    const timer = window.setTimeout(() => {
      if (pending) {
        admit(input);
      }
    }, 135);
    return () => {
      window.clearTimeout(timer);
    };
  }, [fetches, input, settled]);
  return settled;
}

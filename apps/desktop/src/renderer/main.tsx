import type { Version } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  QueryClient,
  QueryClientProvider,
  skipToken,
  useQuery,
} from "@tanstack/react-query";
import { createRoot } from "react-dom/client";

import { subscribeToCore } from "./ipc/client";

import "@gameartcraft/ui/styles.css";

const queryClient = new QueryClient();
const queryKey = ["core-version"] as const;
subscribeToCore((client) => {
  const requestVersion = async () => {
    try {
      await queryClient.cancelQueries({ queryKey });
      await queryClient.resetQueries({ queryKey });
      await queryClient.query({
        queryKey,
        queryFn: async ({ signal }) =>
          await client.version(undefined, { signal }),
        staleTime: 0,
        retry: false,
      });
    } catch {
      // Query exposes the error state to the window.
    }
  };
  void requestVersion();
});

function App() {
  const { data: version, isError } = useQuery<Version>({
    queryKey,
    queryFn: skipToken,
  });
  let message = "Connecting to core…";
  if (isError) {
    message = "Core unavailable";
  }
  return (
    <main className="mx-auto max-w-lg space-y-4 p-10">
      <h1 className="text-2xl font-semibold">GameArtCraft</h1>
      <p>Desktop Walking Skeleton</p>
      <output className="block">
        {version ? (
          <>
            <span className="block">Application: {version.appVersion}</span>
            <span className="block">Core: {version.coreVersion}</span>
          </>
        ) : (
          message
        )}
      </output>
      <Button
        onClick={() => {
          window.postMessage("core:connect", "*");
        }}
      >
        Refresh version
      </Button>
    </main>
  );
}

const root = document.querySelector("#root");
if (!root) {
  throw new Error("Missing application root");
}
createRoot(root).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
);

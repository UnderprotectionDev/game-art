import type { contract } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { ContractRouterClient } from "@orpc/contract";
import {
  QueryClient,
  QueryClientProvider,
  skipToken,
  useQuery,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import { ConnectionDiagnostics } from "./features/ai-connection/ui/connection-diagnostics";
import { subscribeToCore } from "./ipc/client";
import { chooseCodexExecutable } from "./ipc/system";

import "@gameartcraft/ui/styles.css";

const queryClient = new QueryClient();

function App() {
  const [connection, setConnection] = useState<{
    client: ContractRouterClient<typeof contract>;
    id: number;
  }>();
  useEffect(
    () =>
      subscribeToCore((client) => {
        setConnection((previous) => ({ client, id: (previous?.id ?? 0) + 1 }));
      }),
    []
  );

  const { data: version, isError } = useQuery({
    queryKey: ["core-version", connection?.id],
    queryFn: connection
      ? async ({ signal }) =>
          await connection.client.version(undefined, { signal })
      : skipToken,
    retry: false,
  });
  let message = "Connecting to core…";
  if (isError) {
    message = "Core unavailable";
  }
  return (
    <main className="mx-auto max-w-lg space-y-4 p-8">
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
      {connection && (
        <ConnectionDiagnostics
          client={connection.client}
          connectionId={connection.id}
          chooseExecutable={chooseCodexExecutable}
        />
      )}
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

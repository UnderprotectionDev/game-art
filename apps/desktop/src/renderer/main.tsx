import type { contract } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Card, CardContent } from "@gameartcraft/ui/components/card";
import { Spinner } from "@gameartcraft/ui/components/spinner";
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
    <main className="bg-workbench-background text-workbench-text flex min-h-screen flex-col">
      <header className="border-workbench-divider flex items-center justify-between gap-2 border-b px-6 py-3">
        <p className="text-subhead font-semibold">GameArtCraft</p>
        {version && (
          <div className="text-caption text-workbench-muted-text flex flex-wrap gap-x-3 gap-y-1 font-mono">
            <span>Application: {version.appVersion}</span>
            <span>Core: {version.coreVersion}</span>
          </div>
        )}
      </header>
      <div className="mx-auto w-full max-w-[620px] flex-1 px-6 py-6">
        {!version && (
          <Card className="mb-3">
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <output className="flex items-center gap-2">
                {!isError && <Spinner aria-hidden="true" />}
                {message}
              </output>
              <Button
                variant="secondary"
                size="compact"
                onClick={() => {
                  window.postMessage("core:connect", "*");
                }}
              >
                Retry connection
              </Button>
            </CardContent>
          </Card>
        )}
        {connection && (
          <ConnectionDiagnostics
            client={connection.client}
            connectionId={connection.id}
            chooseExecutable={chooseCodexExecutable}
          />
        )}
      </div>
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

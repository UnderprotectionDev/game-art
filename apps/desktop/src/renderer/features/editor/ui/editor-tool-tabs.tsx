import { Tabs, TabsContent } from "@gameartcraft/ui/components/tabs";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";

const VisitedTools = createContext<ReadonlySet<string>>(new Set());

/** Base UI owns navigation. A tool is mounted on its first visit and retained
 * thereafter so changing inspectors cannot silently discard an open draft.
 * Unvisited tools do not perform their potentially expensive project reads.
 */
export function EditorToolTabs({
  defaultValue,
  children,
}: {
  defaultValue: string;
  children: ReactNode;
}) {
  const visits = useCreateStore<ReadonlySet<string>>(new Set([defaultValue]));
  const visited = useSelector(visits);
  return (
    <Tabs
      defaultValue={defaultValue}
      className="min-w-0"
      onValueChange={(value) => {
        if (typeof value === "string") {
          visits.setState((previous) =>
            previous.has(value) ? previous : new Set([...previous, value])
          );
        }
      }}
    >
      <VisitedTools.Provider value={visited}>{children}</VisitedTools.Provider>
    </Tabs>
  );
}

export function EditorToolPanel({
  value,
  children,
}: {
  value: string;
  children: ReactNode;
}) {
  const visited = useContext(VisitedTools).has(value);
  return (
    <TabsContent value={value} keepMounted={visited}>
      {visited && children}
    </TabsContent>
  );
}

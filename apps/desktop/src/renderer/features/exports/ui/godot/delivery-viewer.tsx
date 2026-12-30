import { Tabs, TabsList, TabsTrigger } from "@gameartcraft/ui/components/tabs";
import type { ReactNode, Ref } from "react";

import { ViewerPanel } from "./delivery-parts";

/** The picture side with its views under named tabs. One view alone has its
 * name as a title. */
export function ViewerTabs({
  ref,
  label,
  names,
  tab,
  onTab,
  hint,
  controls,
  children,
}: {
  ref?: Ref<HTMLDivElement>;
  /** What the views show, such as "Clip". */
  label: string;
  names: readonly string[];
  /** Only for a caller that needs to know the view. */
  tab?: string;
  onTab?: (name: string) => void;
  hint?: string;
  controls?: ReactNode;
  /** One `TabsContent` for each name. */
  children: ReactNode;
}) {
  return (
    <Tabs
      ref={ref}
      className="godot-viewer-tabs"
      defaultValue={names[0]}
      value={tab}
      onValueChange={(next: unknown) => {
        const name = names.find((known) => known === next);
        if (name !== undefined) {
          onTab?.(name);
        }
      }}
    >
      <ViewerPanel
        label={label}
        toolbar={
          names.length === 1 ? (
            <h2>{names[0]}</h2>
          ) : (
            <TabsList aria-label={`${label} views`}>
              {names.map((name) => (
                <TabsTrigger key={name} value={name}>
                  {name}
                </TabsTrigger>
              ))}
            </TabsList>
          )
        }
        {...{ hint, controls }}
      >
        {children}
      </ViewerPanel>
    </Tabs>
  );
}

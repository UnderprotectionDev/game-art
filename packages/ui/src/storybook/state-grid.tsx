import type { ReactNode } from "react";

/*
 * Story helper: renders one frame per Paper interaction state. Hover,
 * pressed and focus are pinned through `data-preview-state`, which only the
 * Storybook stylesheet (.storybook/storybook.css) understands.
 */
type PreviewState = "default" | "hover" | "pressed" | "focus" | "disabled";

interface StateGridProps {
  states?: readonly PreviewState[];
  children: (state: PreviewState) => ReactNode;
}

const labels: Record<PreviewState, string> = {
  default: "Default",
  hover: "Hover",
  pressed: "Pressed",
  focus: "Focus",
  disabled: "Disabled",
};

const allStates: readonly PreviewState[] = [
  "default",
  "hover",
  "pressed",
  "focus",
  "disabled",
];

function StateGrid({ states = allStates, children }: StateGridProps) {
  return (
    <div className="flex flex-wrap gap-6">
      {states.map((state) => (
        <div key={state} className="flex min-w-[120px] flex-col gap-[14px]">
          <div className="text-label tracking-label text-workbench-label-text leading-4 uppercase">
            {labels[state]}
          </div>
          <div
            data-preview-state={
              state === "default" || state === "disabled" ? undefined : state
            }
          >
            {children(state)}
          </div>
        </div>
      ))}
    </div>
  );
}

function StorySection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-label tracking-label text-workbench-faint-text leading-[18px] font-semibold uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}

export { StateGrid, StorySection };
export type { PreviewState };

import type { Meta, StoryObj } from "@storybook/react-vite";

import { StateGrid, StorySection } from "../storybook/state-grid";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";

/*
 * Paper: Components · Overlays + disclosure › Card · Accordion. One section
 * open at a time; header rows carry a 96px value lane before the chevron.
 * The warning marker is story composition copied from the card.
 */
const meta = {
  title: "Components/Accordion",
  component: Accordion,
} satisfies Meta<typeof Accordion>;
export default meta;
type Story = StoryObj<typeof meta>;

function TriggerRow({ title, value }: { title: string; value: string }) {
  return (
    <>
      <span className="flex-1">{title}</span>
      <span className="text-label text-workbench-faint-text w-[96px] shrink-0 text-right font-mono leading-[18px] font-normal">
        {value}
      </span>
    </>
  );
}

function WarningMarker() {
  return (
    <div className="rounded-tag bg-workbench-warning/14 flex h-6 items-center self-start pl-2">
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="-mr-0.5 size-[14px] shrink-0"
      >
        <path
          d="M12 5v9"
          fill="none"
          stroke="var(--color-workbench-warning)"
          strokeWidth="3"
          strokeLinecap="square"
        />
        <path
          d="M12 18.5v1"
          fill="var(--color-workbench-warning)"
          stroke="var(--color-workbench-warning)"
          strokeWidth="3.4"
          strokeLinecap="square"
        />
      </svg>
      <span className="text-label text-workbench-warning flex h-6 items-center px-2 leading-4 font-semibold">
        1 check needs a fix
      </span>
    </div>
  );
}

function QaAccordion({ defaultValue }: { defaultValue: string[] }) {
  return (
    <Accordion defaultValue={defaultValue} className="max-w-[596px]">
      <AccordionItem value="animations">
        <AccordionTrigger>
          <TriggerRow title="Animations" value="3 of 4" />
        </AccordionTrigger>
        <AccordionContent>
          Idle, Walk and Attack are approved. Hurt is still a working draft.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="palette">
        <AccordionTrigger>
          <TriggerRow title="Palette checks" value="5 of 6" />
        </AccordionTrigger>
        <AccordionContent>
          <p>
            Fox Tinkerer passes palette limit, 64 × 64 canvas and transparent
            background. One check needs attention before export.
          </p>
          <div className="flex flex-col gap-2">
            <WarningMarker />
            <p className="text-data text-workbench-text leading-5">
              Walk · frame 6 has a stray pixel outside the silhouette
            </p>
          </div>
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="export">
        <AccordionTrigger>
          <TriggerRow title="Export settings" value="PNG · 2×" />
        </AccordionTrigger>
        <AccordionContent>
          PNG sprite sheet at 2× with nearest-neighbour scaling.
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

export const Default: Story = {
  render: () => <QaAccordion defaultValue={["palette"]} />,
};

/* Paper draws closed and open rows; focus uses the shared white ring. */
export const States: Story = {
  render: () => (
    <StorySection title="Trigger states">
      <StateGrid states={["default", "focus"]}>
        {() => (
          <Accordion className="w-[420px]">
            <AccordionItem value="animations">
              <AccordionTrigger>
                <TriggerRow title="Animations" value="3 of 4" />
              </AccordionTrigger>
              <AccordionContent>
                Idle, Walk and Attack are approved.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        )}
      </StateGrid>
    </StorySection>
  ),
};

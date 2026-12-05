import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Overlays + disclosure › Card · Accordion. A #1C1C1C
 * strip with radius 8 and a 1px #404040 inset ring; items are split by a
 * #404040 divider and padded 16px inline; header rows are 44px; the chevron
 * is muted when closed and full text colour when open. Paper clips the strip
 * (overflow clip). Paper explicitly specifies a full-width row focus exception:
 * a 2px white inset ring, kept inside the strip.
 */
function Accordion({ className, ...props }: AccordionPrimitive.Root.Props) {
  return (
    <AccordionPrimitive.Root
      data-slot="accordion"
      className={cn(
        "rounded-card bg-workbench-strip text-workbench-text shadow-panel flex w-full flex-col overflow-clip font-sans",
        className
      )}
      {...props}
    />
  );
}

function AccordionItem({ className, ...props }: AccordionPrimitive.Item.Props) {
  return (
    <AccordionPrimitive.Item
      data-slot="accordion-item"
      className={cn(
        "not-first:border-workbench-divider not-first:border-t",
        className
      )}
      {...props}
    />
  );
}

function AccordionTrigger({
  className,
  children,
  ...props
}: AccordionPrimitive.Trigger.Props) {
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn(
          "group/accordion-trigger text-body text-workbench-text **:data-[slot=accordion-trigger-icon]:text-workbench-muted-text aria-expanded:**:data-[slot=accordion-trigger-icon]:text-workbench-text rounded-card relative flex h-11 flex-1 items-center gap-4 px-4 text-left leading-5 font-semibold outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-workbench-focus)] aria-disabled:pointer-events-none **:data-[slot=accordion-trigger-icon]:ml-auto **:data-[slot=accordion-trigger-icon]:size-4",
          className
        )}
        {...props}
      >
        {children}
        <ChevronDownIcon
          data-slot="accordion-trigger-icon"
          className="pointer-events-none shrink-0 group-aria-expanded/accordion-trigger:hidden"
        />
        <ChevronUpIcon
          data-slot="accordion-trigger-icon"
          className="pointer-events-none hidden shrink-0 group-aria-expanded/accordion-trigger:inline"
        />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

function AccordionContent({
  className,
  children,
  ...props
}: AccordionPrimitive.Panel.Props) {
  return (
    <AccordionPrimitive.Panel
      data-slot="accordion-content"
      className="data-open:animate-accordion-down data-closed:animate-accordion-up text-action-compact leading-doc-body text-workbench-muted-text overflow-hidden duration-120"
      {...props}
    >
      <div
        className={cn(
          "flex h-(--accordion-panel-height) flex-col gap-3 px-4 pb-[19px] data-ending-style:h-0 data-starting-style:h-0",
          className
        )}
      >
        {children}
      </div>
    </AccordionPrimitive.Panel>
  );
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent };

import type { Meta, StoryObj } from "@storybook/react-vite";
import { BanIcon, CheckIcon, MinusIcon } from "lucide-react";

import { StorySection } from "../storybook/state-grid";
import { Button } from "./button";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "./trace";

/* Paper: Components · Production + library › Card · Trace. */
const meta = { title: "Components/Trace", component: Trace } satisfies Meta;
export default meta;

function DoneStep({ title, result }: { title: string; result: string }) {
  return (
    <TraceLine>
      <TraceIcon>
        <CheckIcon strokeWidth={3} />
      </TraceIcon>
      <TraceTitle>{title}</TraceTitle>
      <TraceDescription>{result}</TraceDescription>
    </TraceLine>
  );
}

function FailedStep() {
  return (
    <TraceCollapsible defaultOpen>
      <TraceCollapsibleTrigger>
        <TraceLine status="error">
          <TraceIcon>
            <BanIcon strokeWidth={2.5} />
          </TraceIcon>
          <TraceTitle>README conflict</TraceTitle>
          <TraceDescription>Failed · 0.2 s</TraceDescription>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <span>README says 3 files, the manifest lists 2.</span>
        <Button variant="secondary" size="compact">
          Retry
        </Button>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

function SkippedStep() {
  return (
    <TraceLine status="skipped">
      <TraceIcon>
        <MinusIcon strokeWidth={2.5} />
      </TraceIcon>
      <TraceTitle>Sample mappings</TraceTitle>
      <TraceDescription>Skipped · previous step failed</TraceDescription>
    </TraceLine>
  );
}

/* Paper sample, 1:1. */
export const Default: StoryObj = {
  render: () => (
    <div className="w-[1262px] max-w-full">
      <Trace>
        <DoneStep title="Schema verified" result="Done · 0.4 s" />
        <DoneStep title="File checksums" result="Done · 1.1 s" />
        <FailedStep />
        <SkippedStep />
      </Trace>
    </div>
  ),
};

/* Each Paper step state on its own. */
export const States: StoryObj = {
  render: () => (
    <div className="flex w-[720px] max-w-full flex-col gap-6">
      <StorySection title="Done">
        <Trace>
          <DoneStep title="Schema verified" result="Done · 0.4 s" />
        </Trace>
      </StorySection>
      <StorySection title="Failed · expanded with cause and Retry">
        <Trace>
          <FailedStep />
        </Trace>
      </StorySection>
      <StorySection title="Failed · collapsed">
        <Trace>
          <TraceCollapsible>
            <TraceCollapsibleTrigger>
              <TraceLine status="error">
                <TraceIcon>
                  <BanIcon strokeWidth={2.5} />
                </TraceIcon>
                <TraceTitle>README conflict</TraceTitle>
                <TraceDescription>Failed · 0.2 s</TraceDescription>
              </TraceLine>
            </TraceCollapsibleTrigger>
            <TraceCollapsibleContent>
              <span>README says 3 files, the manifest lists 2.</span>
            </TraceCollapsibleContent>
          </TraceCollapsible>
        </Trace>
      </StorySection>
      <StorySection title="Skipped">
        <Trace>
          <SkippedStep />
        </Trace>
      </StorySection>
    </div>
  ),
};

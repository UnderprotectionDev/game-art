import { Button } from "@gameartcraft/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@gameartcraft/ui/components/collapsible";
import { ChevronDownIcon } from "lucide-react";

import type { generationAvailability } from "../generation-availability";

type Availability = ReturnType<typeof generationAvailability>;

const sessionMessages: Record<Availability, string> = {
  notVerified: "Session capability not verified. Check AI Connection.",
  unavailable: "Image generation unavailable in this session.",
  firstGeneration: "First generation will verify the image tool.",
  verified:
    "Image tool verified in this session. Individual turns may still fail.",
};

export function GenerationCapabilities({
  availability,
}: {
  availability: Availability;
}) {
  const sessionCanGenerate =
    availability === "verified" || availability === "firstGeneration";
  return (
    <section
      aria-labelledby="generation-controls-heading"
      className="rounded-card bg-workbench-strip border-workbench-divider space-y-2 border p-3"
    >
      <h3 id="generation-controls-heading" className="text-label font-semibold">
        Generation controls
      </h3>
      <output className="text-label block">
        {sessionMessages[availability]}
      </output>
      <Collapsible defaultOpen>
        <CollapsibleTrigger
          render={
            <Button
              variant="ghost"
              size="compact"
              className="group w-full justify-between px-0"
            />
          }
        >
          Capability details
          <ChevronDownIcon
            aria-hidden="true"
            className="text-workbench-muted-text group-aria-expanded:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 pt-2">
          <div className="space-y-1">
            <h4 className="text-label">App-server supported requests</h4>
            <ul className="text-caption text-workbench-muted-text list-disc pl-4">
              <li>Text generation</li>
              <li>Single reference</li>
              <li>Full-image prompt edit</li>
              <li>
                Transparent background request (verify actual alpha on output)
              </li>
              <li>
                Multiple candidates via separate turns, not a native batch
              </li>
            </ul>
            <p className="text-caption">
              Documented provider capabilities; individual modes are not
              verified by the general image tool check. Reference generation
              from an approved Revision is{" "}
              {sessionCanGenerate
                ? "available in this composer"
                : "unavailable in this session"}
              . AI Edit is not yet available.
            </p>
          </div>
          <div className="space-y-1">
            <h4 className="text-label">
              Local preparation (not AI parameters)
            </h4>
            <ul className="text-caption text-workbench-muted-text list-disc pl-4">
              <li>
                Target Size: 16 × 16, 32 × 32, 64 × 64, 128 × 128 px. Prepared
                locally from the Candidate; not the provider’s output
                resolution.
              </li>
              <li>Grid and scaling</li>
              <li>Palette Lock</li>
              <li>Alpha cleanup and threshold</li>
            </ul>
          </div>
          <div className="space-y-1">
            <h4 className="text-label">Native controls unavailable</h4>
            <p className="text-caption text-workbench-muted-text">
              Quality and Exact source size are provider-managed (auto). Mask
              and Partial images are unsupported. AI seed and a separate
              negative prompt are unverified. None are selectable or sent as
              native parameters.
            </p>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}

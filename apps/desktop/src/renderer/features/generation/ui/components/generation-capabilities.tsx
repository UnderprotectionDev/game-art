import type { GenerationSettings } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@gameartcraft/ui/components/popover";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import type { generationAvailability } from "../generation-availability";
import { dimensions } from "./generation-settings-fields";

type Availability = ReturnType<typeof generationAvailability>;

export const sessionMessages: Record<Availability, string> = {
  disabled: "Codex is off. Enable it in AI Connection.",
  offline: "Offline. Generation and AI Edit require a connection.",
  checking: "Checking Codex…",
  notVerified: "Codex is not ready. Check AI Connection.",
  unavailable: "Image generation unavailable in this session.",
  firstGeneration: "First generation will verify the image tool.",
  verified:
    "Image tool verified in this session. Individual turns may still fail.",
};

function CapabilityRow({
  children,
  detail,
  active = true,
}: {
  children: ReactNode;
  detail: string;
  active?: boolean;
}) {
  return (
    <li data-active={active}>
      <span>{children}</span>
      <span>{detail}</span>
    </li>
  );
}

export function GenerationCapabilities({
  availability,
  settings,
  promptLength,
  count,
  profile,
  reference,
  referenceConflict,
  edit,
  palette,
  paletteLock,
  onGridChange,
  disabled,
}: {
  availability: Availability;
  settings: GenerationSettings;
  promptLength: number;
  count: number;
  profile?: string;
  reference?: string;
  referenceConflict: boolean;
  edit: boolean;
  palette?: string;
  paletteLock: boolean;
  onGridChange: (grid: GenerationSettings["grid"]) => void;
  disabled: boolean;
}) {
  const requestCount = count === 1 ? "1 request" : `${count} separate requests`;
  return (
    <Popover>
      <PopoverTrigger
        aria-label="Capability details"
        render={
          <Button type="button" variant="ghost" className="composer-link" />
        }
      >
        What&apos;s sent <ChevronRight size={12} />
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="end"
        sideOffset={28}
        alignOffset={12}
        className="composer-capabilities"
      >
        <div className="composer-capabilities-heading">
          <PopoverTitle>Before you spend</PopoverTitle>
          <span>{requestCount}</span>
        </div>
        <section>
          <h3>Sent with each request</h3>
          <ul>
            <CapabilityRow
              detail={`${promptLength} characters`}
              active={promptLength > 0}
            >
              Prompt
            </CapabilityRow>
            <CapabilityRow
              detail={
                settings.transparentBackground
                  ? "checked on return"
                  : "no preference"
              }
              active={settings.transparentBackground}
            >
              Transparent background request
            </CapabilityRow>
            <CapabilityRow
              detail={profile === undefined ? "off" : "as text"}
              active={Boolean(profile)}
            >
              Style Profile rules{profile === undefined ? "" : ` · ${profile}`}
            </CapabilityRow>
            <CapabilityRow
              detail={
                referenceConflict
                  ? "Choose one reference first"
                  : (reference ?? "none")
              }
              active={!referenceConflict && Boolean(reference)}
            >
              {edit ? "Source Revision image" : "Reference image"}
            </CapabilityRow>
          </ul>
        </section>
        <section>
          <h3>Done on this Mac after it comes back</h3>
          <ul>
            <CapabilityRow detail="local target">
              Target Size · {dimensions(settings.targetSize)}
            </CapabilityRow>
            {settings.artType === "pixelArt" && (
              <li data-active="true">
                <label htmlFor="generation-grid">Pixel grid</label>
                <NativeSelect
                  id="generation-grid"
                  value={settings.grid}
                  disabled={disabled}
                  onChange={(event) => {
                    onGridChange(
                      event.target.value === "auto" ? "auto" : "none"
                    );
                  }}
                >
                  <NativeSelectOption value="auto">
                    Automatic
                  </NativeSelectOption>
                  <NativeSelectOption value="none">Off</NativeSelectOption>
                </NativeSelect>
              </li>
            )}
            <CapabilityRow
              detail={paletteLock ? "applied locally" : "off"}
              active={paletteLock}
            >
              Palette Lock{palette === undefined ? "" : ` · ${palette}`}
            </CapabilityRow>
            <CapabilityRow detail="in editor">Alpha cleanup</CapabilityRow>
          </ul>
        </section>
        <section>
          <h3>Native controls unavailable</h3>
          <div className="composer-capability-tags">
            {[
              "Quality",
              "Seed",
              "Mask",
              "Exact source size",
              "Partial images",
            ].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <p>Usage comes from your plan. Exact cost isn’t reported.</p>
          <p className="composer-session-message">
            {sessionMessages[availability]}
          </p>
        </section>
      </PopoverContent>
    </Popover>
  );
}

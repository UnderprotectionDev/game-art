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

import type { GenerationGate } from "../../../jobs/ui/generation-gate";
import { purposes } from "../../../references/ui/components/purpose";
import type { ReferenceComposer } from "../../../references/ui/use-reference-composer";
import type { generationAvailability } from "../generation-availability";
import { dimensions } from "./generation-settings-fields";

type Availability = ReturnType<typeof generationAvailability>;

export const sessionMessages: Record<Availability, string> = {
  disabled: "Codex is off. Enable it in AI Connection.",
  offline: "Offline. Generation and AI Edit require a connection.",
  checking: "Checking Codex…",
  notVerified: "Codex is not ready. Check AI Connection.",
  unavailable: "Image generation unavailable in this session.",
  firstGeneration:
    "The first request of each session also checks the image tool.",
  verified:
    "Image tool verified in this session. Individual turns may still fail.",
};

/** For places that offer the way out next to the reason. */
export const shortSessionMessages = {
  disabled: "Codex is off.",
  offline: "Offline.",
  notVerified: "Codex is not ready.",
  unavailable: "Image tool unavailable.",
} as const;

const linkedMessages: Partial<Record<Availability, string>> = {
  disabled: shortSessionMessages.disabled,
  notVerified: shortSessionMessages.notVerified,
};

/** Why no new AI request can start now. */
export function generationBlocked(gate: GenerationGate) {
  let reason: string | undefined;
  if (!gate.canGenerate) {
    const { availability, openConnection } = gate;
    reason =
      (openConnection && linkedMessages[availability]) ??
      sessionMessages[availability];
  } else if (gate.journal.unavailable) {
    reason = "Generation job journal unavailable.";
  } else if (!gate.generationAllowed) {
    const { usage, usageError } = gate.journal;
    reason =
      usage === undefined && !usageError
        ? "Checking the usage limit…"
        : "Generation is paused.";
  }
  return reason;
}

/** The way out of a reason that only AI Connection can settle. */
export function ConnectionLink({
  gate: { availability, canGenerate, openConnection },
}: {
  gate: GenerationGate;
}) {
  return (
    !canGenerate &&
    availability !== "checking" &&
    // Being offline is not settled there.
    availability !== "offline" &&
    openConnection && (
      <>
        {" "}
        <Button
          type="button"
          variant="link"
          size={null}
          className="underline"
          onClick={openConnection}
        >
          Open AI Connection
        </Button>
      </>
    )
  );
}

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

function PictureRows({
  pictures,
  active,
}: {
  pictures: ReferenceComposer["sent"];
  active: boolean;
}) {
  return pictures.map(({ resultId, name, version, purpose, size }) => (
    <CapabilityRow
      key={resultId}
      active={active}
      detail={[purposes[purpose].label, version, size]
        .filter(Boolean)
        .join(" · ")}
    >
      {name}
    </CapabilityRow>
  ));
}

export function GenerationCapabilities({
  availability,
  settings,
  promptLength,
  count,
  profile,
  reference,
  pictures,
  profileReference = false,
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
  /** The picked pictures, when they come from a Reference Set. */
  pictures?: Pick<ReferenceComposer, "sent" | "stays">;
  /** The Style Profile has a reference picture of its own. */
  profileReference?: boolean;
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
            {pictures ? (
              <PictureRows pictures={pictures.sent} active />
            ) : (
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
            )}
          </ul>
        </section>
        <section>
          <h3>Done on this device after it comes back</h3>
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
        {pictures && (pictures.stays.length > 0 || profileReference) && (
          <section>
            <h3>Stays on this device</h3>
            <ul>
              <PictureRows pictures={pictures.stays} active={false} />
              {profileReference && (
                <CapabilityRow
                  active={false}
                  detail="its rules and palette still go as text"
                >
                  {profile}&apos;s own reference picture
                </CapabilityRow>
              )}
            </ul>
          </section>
        )}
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

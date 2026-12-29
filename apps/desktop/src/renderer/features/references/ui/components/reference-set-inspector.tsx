import type { ReferencePurpose } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  RadioGroup,
  RadioGroupItem,
} from "@gameartcraft/ui/components/radio-group";
import { CheckIcon } from "lucide-react";
import { useId } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { purposeOrder, purposes, PurposeSwatch } from "./purpose";
import { PictureView } from "./set-picture";
import type { SetPicture } from "./set-picture";

function PurposeOption({ purpose }: { purpose: ReferencePurpose }) {
  const id = useId();
  const { label, takes } = purposes[purpose];
  return (
    <label className="group/purpose rounded-card bg-workbench-surface-quiet border-workbench-border has-data-checked:border-workbench-selection-light has-focus-visible:ring-workbench-focus has-data-checked:bg-workbench-selection-surface relative flex items-center gap-3 border px-3 py-[9px] has-focus-visible:ring-2 has-data-checked:border-2">
      {/* Out of the flow with the hidden input it brings along. */}
      <span className="absolute">
        <RadioGroupItem
          value={purpose}
          className="sr-only"
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-takes`}
        />
      </span>
      <PurposeSwatch purpose={purpose} className="size-2.5" />
      <span className="flex flex-1 flex-col">
        <span
          id={`${id}-label`}
          className="text-body text-workbench-text leading-5 font-semibold"
        >
          {label}
        </span>
        <span
          id={`${id}-takes`}
          className="text-label text-workbench-muted-text leading-[18px]"
        >
          {takes}
        </span>
      </span>
      <CheckIcon
        aria-hidden="true"
        className="text-workbench-text hidden size-4 group-has-data-checked/purpose:block"
        strokeWidth={2.6}
      />
    </label>
  );
}

const afterRemoval: Record<SetPicture["kind"], string> = {
  asset: "The Asset stays in your Library.",
  candidate: "The Candidate stays in your Library.",
  import: "The imported PNG stays in your Library.",
  unknown: "Your project files stay as they are.",
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-data flex min-h-7 items-center justify-between gap-2 leading-[19px]">
      <dt className="text-workbench-muted-text shrink-0">{label}</dt>
      <dd
        className="text-workbench-text min-w-0 text-right font-medium wrap-break-word"
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}

export function ReferenceSetInspector({
  picture,
  otherSets,
  catalog,
  projectId,
  onPurpose,
  onRemove,
}: {
  picture: SetPicture;
  otherSets: string[];
  catalog: CoreQueryUtils["library"];
  projectId: string;
  onPurpose: (purpose: ReferencePurpose) => void;
  onRemove: () => void;
}) {
  const question = useId();
  const { item, name, code } = picture;
  return (
    <aside
      className="reference-set-inspector bg-workbench-sidebar border-pixel-edge flex min-h-0 flex-col border-r"
      aria-label="Selected image"
    >
      <div className="flex min-h-0 flex-1 [scrollbar-width:thin] flex-col gap-3.5 overflow-y-auto px-5 py-[18px]">
        <div className="flex items-center justify-between gap-2">
          <h2
            className="text-heading-compact text-workbench-text truncate leading-7 font-semibold"
            title={name}
          >
            {name}
          </h2>
          <span className="text-caption text-workbench-label-text shrink-0 font-mono leading-[17px]">
            {code}
          </span>
        </div>
        <div className="rounded-card bg-workbench-preview border-workbench-border flex h-[212px] w-full max-w-[298px] shrink-0 items-center justify-center overflow-clip border">
          <PictureView
            picture={picture}
            catalog={catalog}
            projectId={projectId}
            edge={192}
          />
        </div>
        <div className="flex flex-col gap-2">
          <h3
            id={question}
            className="text-data text-workbench-text leading-[19px] font-semibold"
          >
            What should Codex take from it?
          </h3>
          <RadioGroup
            aria-labelledby={question}
            value={item.purpose}
            onValueChange={(value) => {
              const next = purposeOrder.find((purpose) => purpose === value);
              if (next !== undefined) {
                onPurpose(next);
              }
            }}
          >
            {purposeOrder.map((purpose) => (
              <PurposeOption key={purpose} purpose={purpose} />
            ))}
          </RadioGroup>
        </div>
        <hr className="border-workbench-border shrink-0" />
        <dl className="flex flex-col gap-3.5">
          <Fact label="Real size" value={`${item.width} × ${item.height}`} />
          <Fact
            label="In other sets"
            value={otherSets.length === 0 ? "None" : otherSets.join(", ")}
          />
        </dl>
      </div>
      <div className="border-pixel-edge flex shrink-0 flex-col gap-2.5 border-t px-5 pt-4 pb-[18px]">
        <Button
          variant="secondary"
          className="text-data h-10 px-4 leading-[18px]"
          onClick={onRemove}
        >
          Remove from set
        </Button>
        <p className="text-label text-workbench-muted-text text-center leading-[18px]">
          {afterRemoval[picture.kind]}
        </p>
      </div>
    </aside>
  );
}

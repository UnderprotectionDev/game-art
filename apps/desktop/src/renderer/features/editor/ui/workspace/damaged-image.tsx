import type { Candidate } from "@gameartcraft/contracts";

import { useEditOriginal, useReadAgain } from "./editor-current";
import type { useResultImage } from "./editor-current";
import {
  ActionButton,
  InspectorPanel,
  InspectorSection,
  Notice,
} from "./inspector-kit";
import type { Tone } from "./inspector-kit";

type ImageQuery = ReturnType<typeof useResultImage>;

/** Stays true while a failed image is read again. */
export function isDamaged(image: ImageQuery) {
  return !image.isSuccess && image.errorUpdateCount > 0;
}

export function damagedStatus(resultLabel: string) {
  return {
    tone: "danger" as Tone,
    title: "Can’t show this image",
    detail: `${resultLabel} · file missing or damaged`,
  };
}

/** Names a saved image that cannot be shown and leads to its original. */
export function DamagedImage({
  result,
  image,
}: {
  result: Candidate;
  /** The caller's query: one more observer would read the file again. */
  image: ImageQuery;
}) {
  const readAgain = useReadAgain();
  const handleEditOriginal = useEditOriginal(result);
  return (
    <Notice
      tone="danger"
      role="alert"
      title="Can’t show this image"
      action={
        <>
          <ActionButton
            variant="secondary"
            disabled={image.isFetching}
            focusableWhenDisabled
            onClick={() => {
              void readAgain(image.refetch);
            }}
          >
            Try again
          </ActionButton>
          {handleEditOriginal !== undefined && (
            <ActionButton
              variant="secondary"
              onClick={() => {
                handleEditOriginal();
              }}
            >
              Edit original
            </ActionButton>
          )}
        </>
      }
    >
      Its file is missing or damaged.
      {handleEditOriginal !== undefined &&
        " The original PNG is safe, so you can make this again."}
    </Notice>
  );
}

/** What a tool shows in place of its settings for a damaged image. */
export function DamagedInspector({
  title,
  result,
  image,
}: {
  title: string;
  result: Candidate;
  image: ImageQuery;
}) {
  return (
    <InspectorPanel title={title}>
      <InspectorSection rule="none">
        <DamagedImage result={result} image={image} />
      </InspectorSection>
    </InspectorPanel>
  );
}

import { Button } from "@gameartcraft/ui/components/button";

import { slicePieceOf } from "../../../ui-kits/ui/nine-slice/kit-margins";
import { useDelivery, replacedBy } from "./delivery-env";
import type { Delivery } from "./delivery-kind";
import { EvidenceTile, FactRows, FileText } from "./delivery-parts";
import { fileNames, isTheme } from "./delivery-words";
import { useUiKit } from "./ui-kit-env";
import {
  kitOf,
  marginText,
  pieceNames,
  slotOf,
  sortPieces,
  unslicedPieces,
  updatesOf,
} from "./ui-kit-words";

export function ManifestTile() {
  const { complete, noun } = sortPieces(useUiKit().view);
  return (
    <EvidenceTile title="What the manifest is for">
      <p>
        A small file next to the pictures. It says which approved{" "}
        {complete ? "picture" : noun} is in which file.
      </p>
    </EvidenceTile>
  );
}

/** The kit and the margins that go together into the Theme. */
export function TogetherTile({ margins }: { margins: string }) {
  const { name, pieces } = useUiKit().view;
  const { unapproved } = sortPieces(useUiKit().view);
  return (
    <EvidenceTile title="Approved together">
      <FactRows
        rows={[
          {
            label: "Kit",
            value: `${name} · ${pieces.length - unapproved.length} of ${pieces.length} approved`,
          },
          {
            label: "Margins",
            value: margins === "" ? "None saved" : margins,
          },
        ]}
      />
      {unapproved.length > 0 && (
        <p>
          {pieceNames(unapproved)} {unapproved.length === 1 ? "needs" : "need"}{" "}
          your approval first. You can deliver{" "}
          {unapproved.length === 1 ? "it" : "them"} later.
        </p>
      )}
    </EvidenceTile>
  );
}

/** Pieces that the Theme leaves out or draws with older margins, and the way to
 * their own. */
export function MarginsTile() {
  const { view, place } = useUiKit();
  const { out, kept, stretch } = unslicedPieces(view);
  const lacking = [...out, ...kept, ...stretch];
  if (lacking.length === 0) {
    return null;
  }
  const one = out.length === 1;
  const slices = new Set(
    lacking.flatMap(({ piece }) => slicePieceOf(piece) ?? [])
  );
  let title = "Button margins";
  if (out.length > 0) {
    title = "Not in the Theme";
  } else if (kept.length > 0) {
    title = "Older margins";
  }
  return (
    <EvidenceTile title={title}>
      {out.length > 0 && (
        <p>
          {pieceNames(out)} {one ? "has" : "have"} no saved margins, so{" "}
          {one ? "it stays" : "they stay"} out of the Theme.{" "}
          {one ? "Its PNG is" : "Their PNGs are"} delivered as usual.
        </p>
      )}
      {kept.length > 0 && (
        <p>
          The new {pieceNames(kept)} {kept.length === 1 ? "has" : "have"} no
          saved margins, so the Theme keeps the earlier ones:{" "}
          {[
            ...new Set(
              kept.flatMap(({ margins }) =>
                margins === null ? [] : [marginText(margins.settings)]
              )
            ),
          ].join(" and ")}
          .
        </p>
      )}
      {stretch.length > 0 && (
        <p>
          The Theme stretches {pieceNames(stretch)} as a whole until you save
          margins.
        </p>
      )}
      <div className="godot-margins">
        {[...slices].map((slice) => (
          <Button
            key={slice}
            variant="secondary"
            size="sm"
            onClick={() => {
              place.onNineSlice(slice);
            }}
          >
            Set {slice} margins
          </Button>
        ))}
      </div>
    </EvidenceTile>
  );
}

/** Whether the Theme changed with these pictures. */
function ThemeTile({ delivery }: { delivery: Delivery }) {
  const { view } = useDelivery();
  const updates = updatesOf(delivery, replacedBy(view, delivery));
  const { pictures } = kitOf(delivery.content);
  const theme = delivery.pictures.find(isTheme);
  const names = pieceNames(updates);
  const files = fileNames(updates.map(({ file }) => file));
  const one = updates.length === 1;
  if (theme !== undefined) {
    const resliced = updates.filter(
      ({ old, now }) =>
        JSON.stringify(old.margins) !== JSON.stringify(now.margins)
    );
    return (
      <EvidenceTile title="The Theme changed too">
        <p>
          <FileText
            text={`${resliced.length === 0 ? "" : `${pieceNames(resliced)} ${resliced.length === 1 ? "has" : "have"} other margins now. `}This delivery also wrote ${theme.name}. Its path stayed the same, so your scenes still find it.`}
          />
        </p>
      </EvidenceTile>
    );
  }
  if (updates.some(({ now }) => now.margins !== null)) {
    return (
      <EvidenceTile title="The Theme did not change">
        <p>
          <FileText
            text={`It reads ${files} from the same ${one ? "path" : "paths"} with the same margins, so your scenes need no change.`}
          />
        </p>
      </EvidenceTile>
    );
  }
  if (pictures.some(({ margins }) => margins !== null)) {
    const unsliced = updates.filter(({ piece }) => slotOf(piece) !== undefined);
    return (
      <EvidenceTile title={`${names} ${one ? "is" : "are"} not in the Theme`}>
        <p>
          {unsliced.length > 0 &&
            `${pieceNames(unsliced)} ${unsliced.length === 1 ? "has" : "have"} no saved margins. `}
          So the Theme did not need a change, and buttons in your scenes use the
          same files.
        </p>
      </EvidenceTile>
    );
  }
  const line = one ? "its line" : "their lines";
  const { resource } = delivery;
  return (
    <EvidenceTile title={`What changed with ${names}`}>
      <p>
        <FileText
          text={`${resource.before === "same" ? `This delivery wrote only ${files}.` : `This delivery wrote ${files} and ${line} in ${resource.name}.`}${pictures.length > updates.length ? " Every other picture kept its path." : ""}`}
        />
      </p>
    </EvidenceTile>
  );
}

/** What a redelivery touched, and what only the user can look at. */
export function CheckKitTile({ delivery }: { delivery: Delivery }) {
  const { view } = useDelivery();
  const updates = updatesOf(delivery, replacedBy(view, delivery));
  return (
    <>
      <ThemeTile delivery={delivery} />
      <EvidenceTile title="Check in Godot" note="we cannot see it">
        <p>
          That your game shows the new {pieceNames(updates)}{" "}
          {updates.length === 1 ? "picture" : "pictures"}.
        </p>
      </EvidenceTile>
    </>
  );
}

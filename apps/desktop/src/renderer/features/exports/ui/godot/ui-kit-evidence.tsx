import { useDelivery, replacedBy } from "./delivery-env";
import type { Delivery } from "./delivery-kind";
import { EvidenceTile, FileText } from "./delivery-parts";
import { fileNames } from "./delivery-words";
import { useUiKit } from "./ui-kit-env";
import { kitOf, pieceNames, sortPieces, updatesOf } from "./ui-kit-words";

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

/** What a redelivery touched, and what only the user can look at. */
export function CheckKitTile({ delivery }: { delivery: Delivery }) {
  const { view } = useDelivery();
  const updates = updatesOf(delivery, replacedBy(view, delivery));
  const { resource } = delivery;
  const names = pieceNames(updates);
  const files = fileNames(updates.map(({ file }) => file));
  const line = updates.length === 1 ? "its line" : "their lines";
  return (
    <>
      <EvidenceTile title={`What changed with ${names}`}>
        <p>
          <FileText
            text={`${resource.before === "same" ? `This delivery wrote only ${files}.` : `This delivery wrote ${files} and ${line} in ${resource.name}.`}${kitOf(delivery.content).pictures.length > updates.length ? " Every other picture kept its path." : ""}`}
          />
        </p>
      </EvidenceTile>
      <EvidenceTile title="Check in Godot" note="we cannot see it">
        <p>
          That your game shows the new {names}{" "}
          {updates.length === 1 ? "picture" : "pictures"}.
        </p>
      </EvidenceTile>
    </>
  );
}

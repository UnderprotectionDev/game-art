import { Button } from "@gameartcraft/ui/components/button";
import { Spinner } from "@gameartcraft/ui/components/spinner";

import type { RailItem, RailModel, RailStatus } from "../tileset-models";
import { breaksText, counted, kindLabels, sizeText } from "../tileset-text";
import { TilesetsButton } from "./controls";
import type { Tone } from "./controls";
import { SetCover } from "./set-cover";
import { PictureView } from "./tile-art";

function statusText(status: RailStatus): { text: string; tone?: Tone } {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- The default is the approved set.
  switch (status.state) {
    case "draft": {
      return { text: "Draft" };
    }
    case "making": {
      return {
        text: `${status.ready} of ${status.total} ready`,
        tone: "review",
      };
    }
    case "review": {
      return { text: `${status.count} to review`, tone: "review" };
    }
    case "breaks": {
      return {
        text: breaksText(status.tiles, "tile"),
        tone: "danger",
      };
    }
    case "failed": {
      return { text: "Nothing was made", tone: "danger" };
    }
    case "outOfDate": {
      return { text: "Out of date", tone: "warning" };
    }
    default: {
      return { text: "Approved", tone: "success" };
    }
  }
}

function Thumbnail({ picture }: { picture: RailItem["thumbnail"] }) {
  if (picture === null) {
    return <span className="tilesets-rail-empty" aria-hidden="true" />;
  }
  return "atlas" in picture ? (
    <SetCover {...picture} size={48} />
  ) : (
    <PictureView picture={picture} width={48} height={48} />
  );
}

function RailRow({
  item,
  selected,
  onSelect,
}: {
  item: RailItem;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const status = statusText(item.status);
  const detail =
    item.kind === "texture" ? sizeText(item.size) : counted(item.tiles, "tile");
  return (
    <li>
      <Button
        type="button"
        variant="ghost"
        size={null}
        className="tilesets-rail-row"
        aria-current={selected ? "true" : undefined}
        onClick={() => {
          onSelect(item.id);
        }}
      >
        <Thumbnail picture={item.thumbnail} />
        <span>
          <strong title={item.name}>{item.name}</strong>{" "}
          <span>
            {kindLabels[item.kind]} · {detail}
          </span>{" "}
          <span data-tone={status.tone}>{status.text}</span>
        </span>
      </Button>
    </li>
  );
}

function RailList({
  model,
  onSelect,
}: {
  model: RailModel;
  onSelect: (id: string) => void;
}) {
  if (model.state === "loading") {
    return (
      <output className="tilesets-rail-note">
        <Spinner /> Loading tilesets…
      </output>
    );
  }
  if (model.state === "failed") {
    return (
      <div className="tilesets-rail-note" role="alert">
        <p>Your tilesets could not be read. The files are still there.</p>
        <TilesetsButton
          size="small"
          onClick={() => {
            model.onRetry();
          }}
        >
          Try again
        </TilesetsButton>
      </div>
    );
  }
  if (model.items.length === 0) {
    return (
      <p className="tilesets-rail-note">
        No tilesets yet. The one you make first appears here.
      </p>
    );
  }
  return (
    <ul>
      {model.items.map((item) => (
        <RailRow
          key={item.id}
          item={item}
          selected={item.id === model.selectedId}
          onSelect={onSelect}
        />
      ))}
    </ul>
  );
}

export function TilesetRail({
  model,
  drafting,
  onSelect,
  onCreate,
}: {
  model: RailModel;
  /** A new tileset is already open. */
  drafting: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
}) {
  return (
    <nav className="tilesets-rail" aria-label="Tilesets">
      <header>
        <h1>Tilesets</h1>
        <TilesetsButton
          size="small"
          disabledReason={
            drafting ? "The new tileset is already open." : undefined
          }
          onClick={onCreate}
        >
          New tileset
        </TilesetsButton>
      </header>
      <RailList model={model} onSelect={onSelect} />
    </nav>
  );
}

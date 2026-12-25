import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import { Flame, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

import {
  archive,
  assets,
  FIRE,
  LATEST,
  matching,
  openAsset,
  RELIGHT,
  search,
  showPicture,
  throwIn,
  PICTURES,
} from "../archive-state";
import { useLook } from "../choices";
import { useShared } from "../state";
import { useArchiveTour } from "../use-archive-tour";
import { Miniature, AssetPicture } from "./library-pictures";

/** What happened to a picture to make each one, in one word. */
const STEPS = ["As drawn", "Cleaned", "Changed"];

type Stage = "kept" | "burning" | "ash" | "back";

/** Follows the throw on the map, so the words arrive with the pictures. */
function useStage(): Stage {
  const isStill = useStaticMotion();
  const thrownAt = useShared(archive, ({ thrown }) => thrown?.at ?? null);
  const [reached, setReached] = useState<{ at: number; stage: Stage }>();
  useEffect(() => {
    if (thrownAt === null) {
      return () => null;
    }
    const timers = [
      window.setTimeout(() => {
        setReached({ at: thrownAt, stage: "ash" });
      }, FIRE.ash),
      window.setTimeout(
        () => {
          setReached({ at: thrownAt, stage: "back" });
        },
        FIRE.back + RELIGHT * LATEST
      ),
    ];
    return () => {
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
    };
  }, [thrownAt]);
  if (thrownAt === null) {
    return "kept";
  }
  if (isStill) {
    return "back";
  }
  return reached?.at === thrownAt ? reached.stage : "burning";
}

/** The shelves once more as a menu, and the life of the asset on show. */
export function Library() {
  const open = useShared(archive, (state) => state.open);
  const picture = useShared(archive, (state) => state.picture);
  const word = useShared(archive, (state) => state.word);
  const stage = useStage();
  const feather = useLook("feather");
  const outfit = useLook("outfit");
  const isTouring = useArchiveTour();
  // What the library does by itself is not read aloud.
  const voice = isTouring ? "off" : "polite";
  const asset = assets.at(open);
  if (!asset) {
    return null;
  }
  const found = new Set(matching(word));
  const isDyed = asset.row === null && (feather !== null || outfit !== null);
  const isOut = stage === "burning" || stage === "ash";
  const told = {
    Source: `You asked for “${asset.prompt}”.`,
    "Revision 1": "Backdrop removed, every pixel on the grid.",
    "Revision 2": isDyed
      ? "Just as you dressed it at the workshop."
      : `Then you said “${asset.edit}”.`,
  }[PICTURES[picture] ?? "Source"];
  const news = {
    kept: told,
    burning: "Into the fire it goes…",
    ash: "Only ash. Or is it?",
    back: "Back from the trash, with its prompt, Source and every Revision.",
  }[stage];
  return (
    <div className="surface archive">
      <label className="finder">
        <Search aria-hidden="true" size={16} strokeWidth={2.5} />
        <Input
          aria-label="Search the library"
          onChange={(event) => {
            search(event.currentTarget.value);
          }}
          placeholder="Search, for example gold"
          type="search"
          value={word}
        />
        <output aria-live="polite">
          {found.size === assets.length
            ? `${assets.length} assets`
            : `${found.size} found`}
        </output>
      </label>
      <ul aria-label="Assets" className="shelf">
        {assets.map((item, index) => (
          <li key={item.name}>
            <button
              aria-label={item.name}
              aria-pressed={index === open}
              data-missing={!found.has(item)}
              onClick={() => {
                openAsset(index);
              }}
              title={item.name}
              type="button"
            >
              <Miniature asset={item} />
            </button>
          </li>
        ))}
      </ul>
      <header aria-live={voice}>
        <h3>{asset.name}</h3>
        <p>
          {asset.tag}, {asset.size}
        </p>
      </header>
      <ol aria-label="Source and Revisions" className="life" data-out={isOut}>
        {PICTURES.map((name, index) => (
          <li key={name}>
            <button
              aria-pressed={index === picture}
              disabled={isOut}
              onClick={() => {
                showPicture(index);
              }}
              type="button"
            >
              <span className="view" data-picture={index}>
                <AssetPicture asset={asset} picture={index} />
              </span>
              <b>{name}</b>
              <small>
                {STEPS[index]}, {asset.days[index]}
              </small>
            </button>
          </li>
        ))}
      </ol>
      <p aria-live={voice} className="told" data-stage={stage}>
        {news}
      </p>
      <Button
        aria-disabled={isOut}
        data-auto={isTouring && stage === "burning"}
        onClick={() => {
          throwIn();
        }}
      >
        <Flame aria-hidden="true" />
        {stage === "back" ? "Try again" : "Throw it in the fire"}
      </Button>
    </div>
  );
}

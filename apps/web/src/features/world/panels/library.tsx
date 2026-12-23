import { Input } from "@gameartcraft/ui/components/input";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useMemo, useState } from "react";

import { change, cuts, useLook } from "../choices";
import type { OnShow } from "../choices";
import { owlColours } from "../colour";
import { Cutout, ORIGINALS, Sprite } from "../sprite";
import { useShared } from "../state";

interface Asset {
  name: string;
  tag: string;
  prompt: string;
  size: string;
  /** Row of a character sheet, or a kind in the prop atlas. */
  art: OnShow;
}

const assets: Asset[] = [
  {
    name: "Courier owl",
    tag: "Characters",
    prompt: "A courier owl with heavy brows and a small leather bag",
    size: "64 × 64",
    art: { sheet: "owls", row: 0 },
  },
  {
    name: "Phoenix egg",
    tag: "Treasure",
    prompt: "A cracked phoenix egg with fire inside, in a nest of thorns",
    size: "56 × 60",
    art: { kind: "phoenix-egg" },
  },
  {
    name: "Orrery",
    tag: "Treasure",
    prompt: "A brass orrery with rings around a blue crystal planet",
    size: "80 × 88",
    art: { kind: "orrery" },
  },
  {
    name: "Magma boulder",
    tag: "Nature",
    prompt: "A dark boulder split by glowing lava, small rocks at its foot",
    size: "84 × 64",
    art: { kind: "magma-boulder" },
  },
  {
    name: "Rune sword",
    tag: "Treasure",
    prompt: "A glowing blade standing in a stone with carved runes",
    size: "52 × 84",
    art: { kind: "rune-sword" },
  },
  {
    name: "Star shield",
    tag: "Treasure",
    prompt: "A blue enamel shield with a gold star on a small stand",
    size: "56 × 68",
    art: { kind: "shield" },
  },
  {
    name: "Astronomer",
    tag: "Characters",
    prompt: "A tall astronomer in a midnight robe with a fur collar",
    size: "64 × 64",
    art: { sheet: "people", row: 2 },
  },
  {
    name: "Treasure chest",
    tag: "Treasure",
    prompt: "An open chest full of gold, with a pearl chain over the edge",
    size: "72 × 60",
    art: { kind: "chest" },
  },
  {
    name: "Frost crystal",
    tag: "Nature",
    prompt: "A tall ice crystal held by a small gold crown",
    size: "60 × 72",
    art: { kind: "frost-crystal" },
  },
  {
    name: "Moon harp",
    tag: "Treasure",
    prompt: "A harp shaped like a crescent moon with violet strings",
    size: "56 × 76",
    art: { kind: "moon-harp" },
  },
  {
    name: "Herbalist",
    tag: "Characters",
    prompt: "A herbalist in a wide straw hat holding a potted sprout",
    size: "64 × 64",
    art: { sheet: "people", row: 3 },
  },
  {
    name: "Obsidian",
    tag: "Nature",
    prompt: "Black glass shards with embers glowing between them",
    size: "56 × 60",
    art: { kind: "obsidian" },
  },
];
const tags = ["All", "Characters", "Treasure", "Nature"];

/** Pieces taller than the case are shown a size smaller. */
function isTall({ size }: Asset) {
  return Number(size.split(" × ").at(-1)) > 64;
}

/** Search, pick an asset, read how it was made; the plinth outside shows it. */
export function Library() {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("All");
  const [open, setOpen] = useState("Courier owl");
  const [version, setVersion] = useState<string | null>(null);
  const isLoaded = useShared(cuts, (state) => "orrery" in state);
  const feather = useLook("feather");
  const bag = useLook("bag");
  const owl = useLook("owl");
  const recolour = useMemo(
    () => owlColours(owl, feather, bag),
    [owl, feather, bag]
  );
  const word = query.trim().toLowerCase();
  const found = assets.filter(
    (asset) =>
      (tag === "All" || asset.tag === tag) &&
      `${asset.name} ${asset.tag} ${asset.prompt}`.toLowerCase().includes(word)
  );
  const record = assets.find(({ name }) => name === open) ?? assets.at(0);
  const isOwl = record?.name === "Courier owl";
  const draw = ({ art }: Asset, scale: number, isPlain = false) => {
    if ("kind" in art) {
      return isLoaded ? <Cutout kind={art.kind} scale={scale} /> : null;
    }
    const isBird = art.sheet === "owls";
    return (
      <Sprite
        cell={64}
        recolour={isBird && !isPlain ? recolour : undefined}
        row={isBird ? owl * 2 : art.row}
        scale={scale}
        sheet={art.sheet}
      />
    );
  };
  const isChanged = isOwl && (feather !== null || bag !== null);
  const versions = [
    ...(isOwl ? ["Source"] : []),
    "Revision 1",
    ...(isChanged ? ["Revision 2"] : []),
  ];
  const shown =
    versions.find((name) => name === version) ?? versions.at(-1) ?? "";
  const drawVersion = (name: string, scale: number) => {
    if (!record) {
      return null;
    }
    return name === "Source" ? (
      <img alt="" height={64 * scale} src={ORIGINALS[owl]} width={64 * scale} />
    ) : (
      draw(record, scale, name === "Revision 1")
    );
  };
  return (
    <div className="surface library">
      <header>
        <Input
          aria-label="Search the library"
          onChange={(event) => {
            setQuery(event.currentTarget.value);
          }}
          placeholder="Search by name, tag or prompt"
          type="search"
          value={query}
        />
        <ToggleGroup
          aria-label="Tag"
          onValueChange={([next]) => {
            setTag(typeof next === "string" ? next : "All");
          }}
          value={[tag]}
        >
          {tags.map((name) => (
            <ToggleGroupItem key={name} value={name}>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </header>
      {record ? (
        <div aria-live="polite" className="showcase">
          <div className="vitrine">
            <div key={`${record.name}${shown}`}>
              {drawVersion(shown, isTall(record) ? 2 : 3)}
            </div>
            {versions.length > 1 ? (
              <ul aria-label="Versions">
                {versions.map((name) => (
                  <li key={name}>
                    <button
                      aria-label={name}
                      aria-pressed={name === shown}
                      onClick={() => {
                        setVersion(name);
                      }}
                      type="button"
                    >
                      {drawVersion(name, 1)}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="plaque">
            <h3>{record.name}</h3>
            <p>“{record.prompt}”</p>
            <dl>
              <div>
                <dt>Size</dt>
                <dd className="data">{record.size}</dd>
              </div>
              <div>
                <dt>Tag</dt>
                <dd>{record.tag}</dd>
              </div>
              <div>
                <dt>Shown</dt>
                <dd>{shown}</dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}
      <ul className="shelf">
        {found.map((asset) => (
          <li key={asset.name}>
            <button
              aria-label={asset.name}
              aria-pressed={open === asset.name}
              onClick={() => {
                setOpen(asset.name);
                setVersion(null);
                change({ onShow: asset.art });
              }}
              title={asset.name}
              type="button"
            >
              {draw(asset, 1)}
            </button>
          </li>
        ))}
        {found.length === 0 ? (
          <li className="empty">Nothing here has that word in it.</li>
        ) : null}
      </ul>
    </div>
  );
}

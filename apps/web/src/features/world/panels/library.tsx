import { Input } from "@gameartcraft/ui/components/input";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useEffect, useMemo, useState } from "react";

import { change, useLook } from "../choices";
import type { OnShow } from "../choices";
import { owlColours } from "../colour";
import { ORIGINALS, Sprite } from "../sprite";

interface Asset {
  name: string;
  tag: string;
  rarity: "rare" | "epic" | "legendary";
  prompt: string;
  size: string;
  /** Cell of the exhibits, or of the owl that came along. */
  art: OnShow;
}

const assets: Asset[] = [
  {
    name: "Courier owl",
    tag: "Characters",
    rarity: "legendary",
    prompt: "A courier owl with heavy brows and a small leather bag",
    size: "64 × 64",
    art: { sheet: "owls", row: 0 },
  },
  {
    name: "Phoenix egg",
    tag: "Treasure",
    rarity: "legendary",
    prompt: "A cracked phoenix egg with fire inside, in a nest of thorns",
    size: "65 × 58",
    art: { sheet: "exhibits", row: 0 },
  },
  {
    name: "Orrery",
    tag: "Treasure",
    rarity: "epic",
    prompt: "A brass orrery with rings around a blue crystal planet",
    size: "57 × 59",
    art: { sheet: "exhibits", row: 1 },
  },
  {
    name: "Molten heart",
    tag: "Nature",
    rarity: "epic",
    prompt: "A dark geode split open, a glowing heart of lava inside",
    size: "63 × 55",
    art: { sheet: "exhibits", row: 2 },
  },
  {
    name: "Rune sword",
    tag: "Treasure",
    rarity: "legendary",
    prompt: "A glowing blade with carved runes, stuck in a mossy stone",
    size: "59 × 63",
    art: { sheet: "exhibits", row: 3 },
  },
  {
    name: "Star shield",
    tag: "Treasure",
    rarity: "rare",
    prompt: "A blue enamel shield with a gold star and two small wings",
    size: "68 × 48",
    art: { sheet: "exhibits", row: 4 },
  },
  {
    name: "Astronomer",
    tag: "Characters",
    rarity: "rare",
    prompt: "A tall astronomer in a midnight cloak with a fur collar",
    size: "48 × 62",
    art: { sheet: "exhibits", row: 9 },
  },
  {
    name: "Treasure chest",
    tag: "Treasure",
    rarity: "epic",
    prompt: "An open chest full of gold and gems, a silk scarf over the edge",
    size: "65 × 57",
    art: { sheet: "exhibits", row: 5 },
  },
  {
    name: "Frost crystal",
    tag: "Nature",
    rarity: "rare",
    prompt: "A cluster of ice crystals held by a gold crown",
    size: "53 × 59",
    art: { sheet: "exhibits", row: 6 },
  },
  {
    name: "Moon harp",
    tag: "Treasure",
    rarity: "epic",
    prompt: "A harp shaped like a crescent moon with violet strings",
    size: "57 × 59",
    art: { sheet: "exhibits", row: 7 },
  },
  {
    name: "Herbalist",
    tag: "Characters",
    rarity: "rare",
    prompt: "A cheerful herbalist in a wide straw hat with a potted sprout",
    size: "53 × 63",
    art: { sheet: "exhibits", row: 10 },
  },
  {
    name: "Obsidian dragon",
    tag: "Nature",
    rarity: "legendary",
    prompt: "The skull of a black glass dragon with glowing ember eyes",
    size: "65 × 57",
    art: { sheet: "exhibits", row: 8 },
  },
];
const tags = ["All", "Characters", "Treasure", "Nature"];

/** Search, pick an asset, read how it was made; the plinth outside shows it. */
export function Library() {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("All");
  const [open, setOpen] = useState("Courier owl");
  const [version, setVersion] = useState<string | null>(null);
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
  const record = found.find(({ name }) => name === open) ?? found.at(0);
  useEffect(() => {
    if (record) {
      change({ onShow: record.art });
    }
  }, [record]);
  const isOwl = record?.name === "Courier owl";
  const draw = ({ art }: Asset, scale: number, isPlain = false) => {
    const isBird = art.sheet === "owls";
    return (
      <Sprite
        cell={isBird ? 64 : 80}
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
          placeholder="Search assets"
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
          <div className="vitrine" data-rarity={record.rarity}>
            <div key={`${record.name}${shown}`}>{drawVersion(shown, 2)}</div>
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
            <b data-rarity={record.rarity}>{record.rarity}</b>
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
                <dt>Version</dt>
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
              aria-pressed={record === asset}
              data-rarity={asset.rarity}
              onClick={() => {
                setOpen(asset.name);
                setVersion(null);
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

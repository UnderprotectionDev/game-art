import type { TerrainOrigin, TerrainSource } from "@gameartcraft/contracts";

import { listed } from "../tileset-text";
import type { TerrainStatus } from "./terrain-frame";
import { textureFile } from "./terrain-models";
import type { TerrainFact } from "./terrain-parts";

export type SourceSide = "upper" | "lower";
export const sourceSides = ["upper", "lower"] as const;

type Unusable = Extract<TerrainSource["now"], { state: "unusable" }>["reason"];
const unusable: Record<Unusable, { short: string; text: string; fix: string }> =
  {
    missing: {
      short: "not there",
      text: "is not in the project folder",
      fix: "Put it back",
    },
    unreadable: {
      short: "can't be read",
      text: "can't be read as a picture",
      fix: "Replace it with a PNG that opens",
    },
    size: {
      short: "another tile size",
      text: "has another tile size now",
      fix: "Save it at its old size",
    },
    seams: {
      short: "no longer repeats",
      text: "no longer repeats on every side",
      fix: "Repair its edges",
    },
  };

const clock = (date: Date) =>
  date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const day = (date: Date, today: Date) =>
  date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== today.getFullYear() && { year: "numeric" }),
  });

/** "14:02" for today, else "12 Dec". */
export function savedShort(savedAt: string, today = new Date()) {
  const date = new Date(savedAt);
  return date.toDateString() === today.toDateString()
    ? clock(date)
    : day(date, today);
}

/** "today 14:02" or "12 Dec 14:02". */
export function savedLong(savedAt: string, today = new Date()) {
  const date = new Date(savedAt);
  return `${date.toDateString() === today.toDateString() ? "today" : day(date, today)} ${clock(date)}`;
}

/** The sources that are not what the atlas holds any more. */
export const changedSides = (terrain: TerrainOrigin) =>
  sourceSides.filter((side) => terrain[side].now.state !== "same");

/** What the atlas was made with: "older grass", or "older files" for both. */
export function olderText(
  terrain: TerrainOrigin,
  name: (of: string) => string
) {
  const [first, ...more] = changedSides(terrain);
  return first === undefined || more.length > 0
    ? "older files"
    : `older ${name(terrain[first].name)}`;
}

/** Where the file of a source stands now. */
export function fileNow({ now }: TerrainSource): TerrainFact {
  const label = "File on disk now";
  if (now.state === "changed") {
    return {
      label,
      value: `saved ${savedLong(now.savedAt)}`,
      tone: "warning",
    };
  }
  return now.state === "same"
    ? { label, value: "the same", tone: "success" }
    : { label, value: unusable[now.reason].short, tone: "danger" };
}

/** What the file of a source is to the atlas. */
export function fileNowText({ name, now }: TerrainSource) {
  return `${textureFile(name)}, ${now.state === "unusable" ? unusable[now.reason].short : "not in the atlas yet"}`;
}

export function sourceFacts(source: TerrainSource): TerrainFact[] {
  const file = textureFile(source.name);
  return [
    {
      label: "This atlas uses",
      value: source.now.state === "same" ? file : `older ${file}`,
    },
    fileNow(source),
  ];
}

/** Next to the file name in a source row. `same` is for an unchanged file. */
export function sourceNote({ now }: TerrainSource, same: string) {
  if (now.state === "changed") {
    return `changed ${savedShort(now.savedAt)}`;
  }
  return now.state === "same" ? same : unusable[now.reason].short;
}

/** A source of a rebuilt atlas next to the one in the approved atlas. */
export function rebuiltNote(source: TerrainSource, approved: TerrainSource) {
  let same = "newer file";
  if (source.sha256 === approved.sha256) {
    same = "unchanged";
  } else if (
    approved.now.state === "changed" &&
    approved.now.sha256 === source.sha256
  ) {
    same = `saved ${savedShort(approved.now.savedAt)}`;
  }
  return sourceNote(source, same);
}

/** Why the sources can't be used for a rebuild, and what would help. */
export function blockedBy(terrain: TerrainOrigin): string | undefined {
  const reasons = sourceSides.flatMap((side) => {
    const { name, now } = terrain[side];
    if (now.state !== "unusable") {
      return [];
    }
    const { text, fix } = unusable[now.reason];
    return `${textureFile(name)} ${text}. ${fix} to rebuild.`;
  });
  return reasons.length === 0 ? undefined : reasons.join(" ");
}

/** Which file changed, for the note above the stage. */
export function changeStatus(terrain: TerrainOrigin, when: string) {
  const sides = changedSides(terrain);
  const broken = sides.find((side) => terrain[side].now.state === "unusable");
  if (broken !== undefined) {
    const { name, now } = terrain[broken];
    return {
      tone: "warning",
      title: `${name} can't be used now`,
      detail: `${textureFile(name)} ${now.state === "unusable" ? unusable[now.reason].text : ""}`,
    } satisfies TerrainStatus;
  }
  const [only] = sides;
  const now = only && terrain[only].now;
  return {
    tone: "warning",
    title: `${listed(sides.map((side) => terrain[side].name))} changed ${when}`,
    detail:
      sides.length === 1 && only !== undefined && now?.state === "changed"
        ? `${textureFile(terrain[only].name)} saved ${savedLong(now.savedAt)}`
        : "both files are newer than the atlas",
  } satisfies TerrainStatus;
}

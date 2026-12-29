import type { ColorFamily } from "@gameartcraft/contracts";

const counts = ["no", "one", "two", "three", "four", "five", "six", "seven"];

export const sentence = (words: string) =>
  words.charAt(0).toUpperCase() + words.slice(1);

const plural = (word: string) =>
  /(?:s|x|z|ch|sh)$/u.test(word) ? `${word}es` : `${word}s`;

/** "Colours come from these seven approved walks" */
export function sourceTitle(count: number, action: string) {
  const name = action.toLowerCase();
  if (count === 0) {
    return `No other approved ${name} yet`;
  }
  return count === 1
    ? `Colours come from this approved ${name}`
    : `Colours come from these ${counts[count] ?? count} approved ${plural(name)}`;
}

/** What the user calls the group, or its colour in plain words. */
export const materialName = (family: ColorFamily, name: string | undefined) => {
  const typed = name?.trim() ?? "";
  return typed === "" ? family : typed;
};

/** "Match the cloak colour" */
export function matchTitle(names: readonly string[]) {
  const [only] = names;
  if (only === undefined) {
    return "Match the colours";
  }
  return names.length === 1
    ? `Match the ${only.toLowerCase()} colour`
    : `Match ${counts[names.length] ?? names.length} colours`;
}

/** "Teal cloak", or "Teal" while the group has no name. */
export function nowWords(
  groups: readonly { family: ColorFamily; name: string | undefined }[]
) {
  return sentence(
    groups
      .map(({ family, name }) => {
        const called = materialName(family, name).toLowerCase();
        return called === family ? family : `${family} ${called}`;
      })
      .join(", ")
  );
}

export const frameWords = (shown: number, all: number) =>
  shown === all ? `all ${all} frames` : `${shown} of ${all} frames`;

/** "Black, grey, 5 more": as much as fits on one line. */
export function alikeWords(families: readonly ColorFamily[]) {
  return sentence(
    families.length <= 3
      ? families.join(", ")
      : `${families.slice(0, 2).join(", ")}, ${families.length - 2} more`
  );
}

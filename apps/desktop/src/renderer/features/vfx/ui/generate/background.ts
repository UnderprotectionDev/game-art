const colourNames: Record<string, string> = {
  "#FF00FF": "magenta",
  "#00FF00": "green",
  "#0000FF": "blue",
  "#FF0000": "red",
  "#00FFFF": "cyan",
  "#FFFF00": "yellow",
};

/** `fallback` is the core's choice; undefined until it answers. */
export function fallbackText(fallback: string | undefined, parts: number) {
  const ask = "Asks for a transparent background.";
  if (fallback === undefined) {
    return ask;
  }
  const colour = colourNames[fallback] ?? fallback;
  const why =
    parts === 0
      ? ""
      : `, the colour farthest from your ${parts === 1 ? "part" : "parts"}`;
  return `${ask} If Codex can’t, it uses ${colour}${why}.`;
}

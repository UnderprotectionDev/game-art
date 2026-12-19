import {
  ScanEye,
  Grid2X2,
  Scaling,
  Pipette,
  Blend,
  Palette,
  Eraser,
  SwatchBook,
  Sparkles,
  Monitor,
} from "lucide-react";

const icons = {
  Inspect: ScanEye,
  Grid: Grid2X2,
  Scale: Scaling,
  Cutout: Pipette,
  Alpha: Blend,
  Palette,
  Eraser,
  Variant: SwatchBook,
  "HD size": Monitor,
};
export type Tool = keyof typeof icons;
const hdTools: Tool[] = ["Inspect", "HD size", "Cutout", "Alpha", "Eraser"];
const pixelTools: Tool[] = [
  "Inspect",
  "Grid",
  "Scale",
  "Cutout",
  "Alpha",
  "Palette",
  "Eraser",
  "Variant",
];
export function EditorDock({
  hd = false,
  active,
  choose,
}: {
  hd?: boolean;
  active: Tool;
  choose: (tool: Tool) => void;
}) {
  return (
    <div className="editor-dock">
      {(hd ? hdTools : pixelTools).map((tool) => {
        const Icon = icons[tool];
        return (
          <button
            key={tool}
            type="button"
            aria-pressed={tool === active}
            onClick={() => {
              choose(tool);
            }}
          >
            <Icon size={17} />
            {tool}
          </button>
        );
      })}
      <a href="#edit" title="Open the AI edit example">
        <Sparkles size={17} />
        AI edit
      </a>
    </div>
  );
}

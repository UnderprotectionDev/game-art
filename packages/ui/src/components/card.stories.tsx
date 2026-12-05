import type { Meta, StoryObj } from "@storybook/react-vite";
import { BadgeCheckIcon } from "lucide-react";
import type { CSSProperties } from "react";

import { Badge } from "./badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./card";

/* Paper: Components · Display + feedback › Card · Card (canonical asset card). */
const meta = { title: "Components/Card", component: Card } satisfies Meta<
  typeof Card
>;
export default meta;
type Story = StoryObj<typeof meta>;

/* Paper: 8px transparency checker #262626 / #3A3A3A. */
const checker: CSSProperties = {
  background:
    "linear-gradient(45deg, var(--color-canvas-checker-dark-alt) 25%, transparent 25%, transparent 75%, var(--color-canvas-checker-dark-alt) 75%) 0 0 / 16px 16px, linear-gradient(45deg, var(--color-canvas-checker-dark-alt) 25%, transparent 25%, transparent 75%, var(--color-canvas-checker-dark-alt) 75%) 8px 8px / 16px 16px, var(--color-canvas-checker-dark)",
};

/* Paper sample sprite (Fox Tinkerer), shown at 128px with pixelated scaling. */
const foxTinkerer = new URL(
  "../storybook/assets/fox-tinkerer.png",
  import.meta.url
).href;

export const Default: Story = {
  render: () => (
    <Card className="w-[372px]">
      {/* Sprite well: 136px, 1px #0A0A0A edge. */}
      <div
        data-slot="card-media"
        className="rounded-t-card border-pixel-edge relative flex h-[136px] items-center justify-center border"
        style={checker}
      >
        <img
          src={foxTinkerer}
          alt="Fox Tinkerer sprite"
          className="size-32 object-contain [image-rendering:pixelated]"
        />
        <div className="rounded-tag bg-workbench-preview/80 text-workbench-text absolute right-2 bottom-2 flex h-5 items-center px-[6px] font-mono text-[11px] leading-[14px]">
          64 × 64 · 2×
        </div>
      </div>
      <CardHeader>
        <CardTitle>Fox Tinkerer</CardTitle>
        <CardDescription>A-01 · R2 · Active Revision</CardDescription>
      </CardHeader>
      <CardContent className="flex items-center gap-[6px]">
        <Badge className="text-workbench-text leading-4">
          <BadgeCheckIcon />
          Revision active
        </Badge>
        <Badge variant="outline">Exported · E-02</Badge>
      </CardContent>
    </Card>
  ),
};

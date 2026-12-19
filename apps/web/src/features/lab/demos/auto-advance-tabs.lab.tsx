import { useMemo, useState } from "react";

import { AutoAdvanceTabs } from "@/features/product/ui/components/auto-advance-tabs/auto-advance-tabs";
import type { AutoAdvanceTabItem } from "@/features/product/ui/components/auto-advance-tabs/auto-advance-tabs";

import { testSpriteUrl } from "../test-image";

const COUNTS = [2, 3, 4];

export default function AutoAdvanceTabsLab() {
  const src = useMemo(() => testSpriteUrl(32), []);
  const [count, setCount] = useState(2);
  const [duration, setDuration] = useState(7);

  const items = useMemo<AutoAdvanceTabItem[]>(
    () =>
      Array.from({ length: count }, (_, index) => ({
        content: (
          <div className="grid h-72 place-items-center bg-neutral-900">
            <img
              alt=""
              className="size-32 [image-rendering:pixelated]"
              src={src}
            />
          </div>
        ),
        description: "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
        id: `item-${index + 1}`,
        title: `Item ${index + 1}`,
      })),
    [count, src]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-6 text-sm">
        <fieldset className="flex gap-3">
          <legend className="mb-1 text-neutral-400">Items</legend>
          {COUNTS.map((value) => (
            <label className="flex items-center gap-1" key={value}>
              <input
                checked={count === value}
                name="auto-advance-count"
                onChange={() => {
                  setCount(value);
                }}
                type="radio"
              />
              {value}
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-400">Cycle: {duration} s</span>
          <input
            max={10}
            min={2}
            onChange={(event) => {
              setDuration(Number(event.target.value));
            }}
            type="range"
            value={duration}
          />
        </label>
      </div>
      <AutoAdvanceTabs
        duration={duration}
        items={items}
        key={count}
        label="Lab items"
      />
    </div>
  );
}

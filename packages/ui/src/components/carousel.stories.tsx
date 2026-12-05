import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";

import { cn } from "../lib/utils";
import walk01 from "../storybook/assets/fox-walk-01.png";
import walk02 from "../storybook/assets/fox-walk-02.png";
import walk03 from "../storybook/assets/fox-walk-03.png";
import {
  Carousel,
  CarouselContent,
  CarouselDots,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "./carousel";
import type { CarouselApi } from "./carousel";

/*
 * Paper: Components · Data + media › Card · Carousel. Frames are recessed
 * #141414 wells (1px #0A0A0A edge); the current frame carries the
 * object-selection ring (2px gap + 2px #5C8BF2). The three sprite PNGs shown on the Paper card are bundled locally.
 */
const meta = {
  title: "Components/Carousel",
  component: Carousel,
} satisfies Meta;
export default meta;
type Story = StoryObj;

// Paper supplies 3 illustrations for its 8-frame example. Repeat the
// provided previews only for the other 5 demo slots, not real animation data.
const previews = [walk01, walk02, walk03];
const frames = Array.from(
  { length: 8 },
  (_, index) => `frame_0${index + 1}.png`
);

function WalkCarousel() {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(1);

  useEffect(() => {
    const update = () => {
      if (api) {
        setCurrent(api.selectedScrollSnap());
      }
    };
    update();
    api?.on("select", update);
    return () => {
      api?.off("select", update);
    };
  }, [api]);

  return (
    <div className="flex w-[596px] flex-col gap-5">
      <div className="text-label text-workbench-faint-text flex items-baseline justify-between leading-[18px]">
        <div className="font-semibold">Fox Tinkerer · Walk</div>
        <div className="font-mono">
          {current + 1} / {frames.length}
        </div>
      </div>
      <Carousel
        setApi={setApi}
        opts={{ align: "center", startIndex: 1, containScroll: false }}
        className="mx-13"
      >
        <div className="relative">
          <CarouselContent className="py-1">
            {frames.map((frame, index) => (
              <CarouselItem key={frame} className="basis-1/3">
                <div className="flex flex-col gap-2">
                  <div
                    className={cn(
                      "rounded-card border-pixel-edge bg-workbench-preview shadow-recessed flex h-[120px] items-center justify-center border",
                      index === current &&
                        "shadow-[inset_0_1px_2px_var(--color-workbench-well-shade),inset_0_-1px_0_var(--color-workbench-well-light),0_0_0_2px_var(--color-workbench-background),0_0_0_4px_var(--color-workbench-selection-light)]"
                    )}
                  >
                    <img
                      src={previews[index % previews.length]}
                      alt=""
                      className="size-24 object-contain [image-rendering:pixelated]"
                    />
                  </div>
                  <div
                    className={cn(
                      "text-label font-mono leading-[18px]",
                      index === current
                        ? "text-workbench-text"
                        : "text-workbench-faint-text"
                    )}
                  >
                    {frame}
                  </div>
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious />
          <CarouselNext />
        </div>
        <CarouselDots className="mt-5" />
      </Carousel>
    </div>
  );
}

export const Default: Story = {
  render: () => <WalkCarousel />,
};

/* First slide: Previous shows the Utility disabled face. */
export const Arrows: Story = {
  render: () => (
    <Carousel className="mx-13 w-[300px]">
      <CarouselContent>
        {frames.slice(0, 3).map((frame, index) => (
          <CarouselItem key={frame}>
            <div className="rounded-card border-pixel-edge bg-workbench-preview shadow-recessed flex h-[120px] items-center justify-center border">
              <img
                src={previews[index]}
                alt=""
                className="size-24 object-contain [image-rendering:pixelated]"
              />
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
  ),
};

import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "./carousel";

const meta = {
  title: "Components/Carousel",
  component: Carousel,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Carousel className="mx-12 w-48">
      <CarouselContent>
        {["One", "Two", "Three"].map((item) => (
          <CarouselItem key={item}>
            <div className="grid h-32 place-items-center rounded-lg border">
              {item}
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
  ),
};

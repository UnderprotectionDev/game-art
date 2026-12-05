import type { Meta, StoryObj } from "@storybook/react-vite";

import { StateGrid, StorySection } from "../storybook/state-grid";
import { Field, FieldContent, FieldDescription, FieldLabel } from "./field";
import { Switch } from "./switch";

/* Paper: Components · Forms + inputs › Card · Switch. */
const meta = { title: "Components/Switch", component: Switch } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => <Switch aria-label="Onion skin" defaultChecked />,
};

const rows = [
  {
    id: "onion",
    label: "Onion skin",
    description: "Ghost the previous and next frame.",
    checked: true,
  },
  {
    id: "numbers",
    label: "Show frame numbers",
    description: "Label each cell on the timeline.",
    checked: false,
  },
  {
    id: "snap",
    label: "Snap to pixel grid",
    description: "Keeps strokes on whole pixels. Shown focused.",
    checked: true,
  },
  {
    id: "auto",
    label: "Auto-export on save",
    description: "Disabled until an export preset exists.",
    checked: false,
    disabled: true,
  },
];

export const WithLabelAndDescription: Story = {
  render: () => (
    <StorySection title="With label + description">
      <div className="flex w-[376px] flex-col">
        {rows.map((row) => (
          <Field
            key={row.id}
            orientation="horizontal"
            data-disabled={row.disabled}
            className="border-workbench-divider gap-4 border-b py-3 last:border-b-0"
          >
            <FieldContent className="gap-0.5">
              <FieldLabel htmlFor={row.id}>{row.label}</FieldLabel>
              <FieldDescription>{row.description}</FieldDescription>
            </FieldContent>
            <Switch
              id={row.id}
              defaultChecked={row.checked}
              disabled={row.disabled}
            />
          </Field>
        ))}
      </div>
    </StorySection>
  ),
};

export const Interaction: Story = {
  render: () => (
    <StorySection title="Interaction (off · on)">
      <div className="flex flex-col gap-6">
        {[false, true].map((checked) => (
          <StateGrid
            key={String(checked)}
            states={["default", "focus", "disabled"]}
          >
            {(state) => (
              <Switch
                aria-label={state}
                defaultChecked={checked}
                disabled={state === "disabled"}
              />
            )}
          </StateGrid>
        ))}
      </div>
    </StorySection>
  ),
};

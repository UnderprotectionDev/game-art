import type { Meta, StoryObj } from "@storybook/react-vite";
import { FolderIcon } from "lucide-react";

import { Button } from "./button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "./field";
import { useAppForm } from "./form";
import { Input } from "./input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "./input-group";
import { Textarea } from "./textarea";

function FormExample() {
  const form = useAppForm({ defaultValues: { name: "" } });
  return (
    <form.AppField name="name">
      {(field) => (
        <field.Field className="w-[372px]">
          <field.FieldLabel htmlFor="form-name">Asset name</field.FieldLabel>
          <Input
            id="form-name"
            value={field.state.value}
            onChange={(event) => {
              field.handleChange(event.target.value);
            }}
            onBlur={field.handleBlur}
          />
          <field.FieldDescription>
            Shown in the Library and in export file names.
          </field.FieldDescription>
        </field.Field>
      )}
    </form.AppField>
  );
}

/*
 * Paper: Components · Forms + inputs › Section · Composed › Card · New
 * project. 20px outer padding, 20px between groups, 6px label gaps, 44px
 * fields and buttons, 16px above the footer. The Card overrides below carry
 * this card's drawn geometry; Card's own defaults belong to Card · Card.
 */
function NewProjectForm() {
  const form = useAppForm({
    defaultValues: {
      name: "Ormancı Platformer",
      description: "Forest platformer, 32 × 32 sprites, Ember 16 palette",
    },
  });
  return (
    <Card className="rounded-overlay bg-workbench-background shadow-floating w-[480px] gap-0 py-0 ring-0">
      <CardHeader className="gap-1 px-5 pt-5">
        <CardTitle className="text-doc-card leading-body text-workbench-text font-semibold">
          New project
        </CardTitle>
        <CardDescription className="text-action-compact leading-doc-body text-workbench-muted-text">
          A project is a folder on your Mac. Sources, Revisions and Exports are
          saved inside it.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-5">
        <FieldGroup>
          <form.AppField name="name">
            {(field) => (
              <field.Field className="gap-[6px]">
                <field.FieldLabel htmlFor="project-name">
                  Project name
                </field.FieldLabel>
                <Input
                  id="project-name"
                  size="dialog"
                  autoFocus
                  value={field.state.value}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                  onBlur={field.handleBlur}
                />
              </field.Field>
            )}
          </form.AppField>
          <form.AppField name="description">
            {(field) => (
              <field.Field className="gap-[6px]">
                <div className="flex items-baseline justify-between">
                  <field.FieldLabel htmlFor="project-description">
                    Description
                  </field.FieldLabel>
                  <field.FieldDescription className="text-workbench-faint-text">
                    Optional
                  </field.FieldDescription>
                </div>
                <Textarea
                  id="project-description"
                  maxLength={280}
                  value={field.state.value}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                  onBlur={field.handleBlur}
                />
                <FieldDescription className="text-workbench-faint-text text-right font-mono">
                  {field.state.value.length} / 280
                </FieldDescription>
              </field.Field>
            )}
          </form.AppField>
          <Field className="gap-[6px]">
            <FieldLabel htmlFor="project-folder">Project folder</FieldLabel>
            <InputGroup className="h-11 pr-2 has-[>[data-align=inline-end]>button]:pr-2">
              <InputGroupAddon className="text-workbench-muted-text">
                <FolderIcon />
              </InputGroupAddon>
              <InputGroupInput
                id="project-folder"
                readOnly
                value="~/Games/Ormanci/art/"
                className="font-mono"
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton className="rounded-tag px-[10px] leading-4">
                  Choose…
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
            <FieldDescription>
              Opens the macOS folder picker. Existing files stay where they are.
            </FieldDescription>
          </Field>
        </FieldGroup>
      </CardContent>
      <CardFooter className="border-workbench-divider justify-end gap-2 rounded-none border-t bg-transparent px-5 pt-4 pb-5">
        <Button variant="secondary">Cancel</Button>
        <Button>Create project</Button>
      </CardFooter>
    </Card>
  );
}

const meta = { title: "Components/Form" } satisfies Meta;
export default meta;
export const Default: StoryObj = { render: () => <FormExample /> };

export const Composed: StoryObj = {
  render: () => (
    <div className="rounded-b-overlay bg-workbench-preview flex justify-center px-6 py-12">
      <NewProjectForm />
    </div>
  ),
};

import {
  paletteErrorSchema,
  paletteErrors,
  savePaletteInputSchema,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@gameartcraft/ui/components/card";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import type { CoreQueryUtils } from "../../../ipc/client";

function parseColors(text: string) {
  return text.split(/[\s,]+/u).filter(Boolean);
}

const colorsTextSchema = z
  .string()
  .refine(
    (text) =>
      savePaletteInputSchema.shape.colors.safeParse(parseColors(text)).success,
    paletteErrors.INVALID_COLORS.message
  );
const draftSchema = z.object({
  name: savePaletteInputSchema.shape.name,
  colorsText: colorsTextSchema,
  selectedId: z.string(),
});

function errorMessage(error: unknown, fallback: string) {
  const code = paletteErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? paletteErrors[code.data].message : fallback;
}

function Swatches({ colors, label }: { colors: string[]; label: string }) {
  return (
    <div className="space-y-2">
      <p className="text-caption text-workbench-muted-text">
        {colors.length} {colors.length === 1 ? "color" : "colors"}
      </p>
      <ul
        aria-label={label}
        className="grid list-none grid-cols-[repeat(auto-fill,minmax(90px,1fr))] gap-2"
      >
        {colors.map((color) => (
          <li
            key={color}
            className="border-workbench-divider rounded-control flex min-w-0 flex-col gap-1 border p-1"
          >
            <span
              aria-hidden="true"
              className="rounded-control h-6"
              style={{ backgroundColor: color }}
            />
            <span className="text-caption text-center font-mono">{color}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SavedPalettes({
  styles,
  projectId,
}: {
  styles: CoreQueryUtils["styles"];
  projectId: string;
}) {
  const queries = useQueryClient();
  const list = styles.listPalettes.queryOptions({
    input: { projectId },
    retry: false,
    networkMode: "always",
  });
  const palettes = useQuery(list);
  const save = useMutation(
    styles.savePalette.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({ queryKey: list.queryKey });
      },
    })
  );
  const form = useForm({
    defaultValues: { name: "", colorsText: "", selectedId: "" },
    validators: { onMount: draftSchema, onChange: draftSchema },
    onSubmit: async ({ value, formApi }) => {
      try {
        const palette = await save.mutateAsync({
          projectId,
          name: value.name,
          colors: parseColors(value.colorsText),
        });
        formApi.reset();
        formApi.setFieldValue("selectedId", palette.id);
      } catch {
        // Mutation error is rendered below; the unsaved draft remains intact.
      }
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Palettes</CardTitle>
        <CardDescription>
          Save named color sets in this project for reuse. Choosing a palette
          does not apply Palette Lock.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!palettes.isFetchedAfterMount && (
          <output>Reading saved palettes…</output>
        )}
        {palettes.isFetchedAfterMount && palettes.isError && (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert">
              {errorMessage(palettes.error, "Could not read saved palettes.")}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                void palettes.refetch();
              }}
            >
              Retry saved palettes
            </Button>
          </div>
        )}
        {palettes.isFetchedAfterMount &&
          palettes.isSuccess &&
          (palettes.data.length === 0 ? (
            <p className="text-caption text-workbench-muted-text">
              No saved palettes yet.
            </p>
          ) : (
            <form.Field name="selectedId">
              {(field) => {
                const selected = palettes.data.find(
                  (palette) => palette.id === field.state.value
                );
                return (
                  <Field>
                    <FieldLabel htmlFor="saved-palette">
                      Saved palette
                    </FieldLabel>
                    <NativeSelect
                      id="saved-palette"
                      className="w-full"
                      value={selected?.id ?? ""}
                      onChange={(event) => {
                        field.handleChange(event.target.value);
                      }}
                    >
                      <NativeSelectOption value="">
                        Choose a palette
                      </NativeSelectOption>
                      {palettes.data.map((palette) => (
                        <NativeSelectOption key={palette.id} value={palette.id}>
                          {palette.name}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                    {selected && (
                      <Swatches
                        colors={selected.colors}
                        label="Selected palette colors"
                      />
                    )}
                  </Field>
                );
              }}
            </form.Field>
          ))}
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!save.isPending) {
              void form.handleSubmit();
            }
          }}
        >
          <form.Field name="name">
            {(field) => (
              <Field>
                <FieldLabel htmlFor="palette-name">Palette name</FieldLabel>
                <Input
                  id="palette-name"
                  value={field.state.value}
                  disabled={save.isPending}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    save.reset();
                    field.handleChange(event.target.value);
                  }}
                />
              </Field>
            )}
          </form.Field>
          <form.Field name="colorsText">
            {(field) => {
              const colors = parseColors(field.state.value);
              const valid = colorsTextSchema.safeParse(
                field.state.value
              ).success;
              return (
                <Field>
                  <FieldLabel htmlFor="palette-colors">
                    Palette colors
                  </FieldLabel>
                  <Textarea
                    id="palette-colors"
                    className="font-mono"
                    value={field.state.value}
                    disabled={save.isPending}
                    aria-describedby="palette-color-help"
                    aria-invalid={field.state.value.length > 0 && !valid}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      save.reset();
                      field.handleChange(event.target.value);
                    }}
                  />
                  <p
                    id="palette-color-help"
                    className="text-caption text-workbench-muted-text"
                  >
                    Enter distinct #RRGGBB hex colors separated by spaces,
                    commas or new lines.
                  </p>
                  {valid && (
                    <Swatches colors={colors} label="Draft palette colors" />
                  )}
                  {field.state.value.length > 0 && !valid && (
                    <p className="text-caption">
                      {paletteErrors.INVALID_COLORS.message}
                    </p>
                  )}
                </Field>
              );
            }}
          </form.Field>
          {save.isError && (
            <p role="alert">
              {errorMessage(save.error, "Could not save the palette. Retry.")}
            </p>
          )}
          {save.isSuccess && <output>Palette saved.</output>}
          <form.Subscribe selector={(state) => state.canSubmit}>
            {(canSubmit) => (
              <div>
                <Button type="submit" disabled={!canSubmit || save.isPending}>
                  {save.isPending ? "Saving palette…" : "Save palette"}
                </Button>
              </div>
            )}
          </form.Subscribe>
        </form>
      </CardContent>
    </Card>
  );
}

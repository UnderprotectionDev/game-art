import type { Palette } from "@gameartcraft/contracts";
import {
  paletteErrorSchema,
  paletteErrors,
  savePaletteInputSchema,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerChannelInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
} from "@ui-sdk/react/color-picker";
import { ChevronDown, Plus } from "lucide-react";
import type { Ref } from "react";
import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";

import type { CoreQueryUtils } from "../../../ipc/client";
import { ariaShortcut, saveShortcut } from "../../../shortcuts";
import { PaletteBand, SaveStatus } from "./art-direction-parts";
import type { PaletteSeed } from "./palette-from-image";

type Styles = Pick<CoreQueryUtils["styles"], "listPalettes" | "savePalette">;
interface Colour {
  id: string;
  hex: string;
}
const makeColour = (hex: string): Colour => ({ id: crypto.randomUUID(), hex });
const validHex = (hex: string) => /^#[0-9a-f]{6}$/iu.test(hex);
/** Reads the #RGB shorthand as the #RRGGBB colour it stands for. */
const fullHex = (hex: string) =>
  /^#[0-9a-f]{3}$/iu.test(hex) ? hex.replaceAll(/[0-9a-f]/giu, "$&$&") : hex;
const parseHex = (value: string) => `#${value.replace(/^#/u, "")}`;
const initialValues = {
  name: "",
  colors: [] as Colour[],
  selectedId: "",
  editingId: undefined as string | undefined,
};
function unusedColour(colors: Colour[]) {
  const used = new Set(colors.map(({ hex }) => hex.toUpperCase()));
  for (let i = 0; i < 16_777_216; i += 1) {
    const hex = `#${i.toString(16).padStart(6, "0").toUpperCase()}`;
    if (!used.has(hex)) {
      return hex;
    }
  }
  return null;
}

export function usePaletteDraft(
  styles: Styles,
  projectId: string,
  onSaved?: (palette: Palette) => void
) {
  const queries = useQueryClient();
  const save = useMutation(
    styles.savePalette.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({
          queryKey: styles.listPalettes.queryOptions({ input: { projectId } })
            .queryKey,
        });
      },
    })
  );
  const validate = ({ value }: { value: typeof initialValues }) =>
    savePaletteInputSchema.safeParse({
      projectId,
      name: value.name,
      colors: value.colors.map(({ hex }) => fullHex(hex)),
    }).success
      ? undefined
      : "Enter a name and distinct RGB colors.";
  const form = useForm({
    defaultValues: initialValues,
    validators: { onMount: validate, onChange: validate },
    onSubmit: async ({ value, formApi }) => {
      try {
        const palette = await save.mutateAsync({
          projectId,
          ...(value.editingId === undefined
            ? {}
            : { editingId: value.editingId }),
          name: value.name,
          colors: value.colors.map(({ hex }) => fullHex(hex)),
        });
        formApi.reset();
        onSaved?.(palette);
      } catch {
        // Retain the draft on a storage failure.
      }
    },
  });
  const values = useSelector(form.store, (state) => state.values);
  const canSubmit = useSelector(form.store, (state) => state.canSubmit);
  const addColour = () => {
    const hex = unusedColour(form.state.values.colors);
    if (hex === null) {
      return;
    }
    const color = makeColour(hex);
    save.reset();
    form.pushFieldValue("colors", color);
    form.setFieldValue("selectedId", color.id);
  };
  const start = (palette?: Palette, colourIndex?: number, name?: string) => {
    save.reset();
    // The saved palette's own ids, so its swatches keep focus when a draft opens.
    const colors = palette?.colors.map((hex) => ({ id: hex, hex })) ?? [];
    const selected =
      colourIndex === undefined ? undefined : colors.at(colourIndex);
    form.reset(
      {
        name: name ?? palette?.name ?? "",
        editingId: palette?.id,
        colors,
        selectedId: selected?.id ?? "",
      },
      { keepDefaultValues: true }
    );
    if (!selected && name === undefined) {
      addColour();
    }
  };
  /** A new palette that begins with the colours of an image. */
  const startFrom = ({ name, colors: hexes }: PaletteSeed) => {
    save.reset();
    form.reset(
      {
        name,
        editingId: undefined,
        colors: hexes.map(makeColour),
        selectedId: "",
      },
      { keepDefaultValues: true }
    );
  };
  const update = (id: string, hex: string) => {
    save.reset();
    form.setFieldValue("colors", (colors) =>
      colors.map((color) => (color.id === id ? { ...color, hex } : color))
    );
  };
  const changeHex = (id: string, text: string) => {
    const parts = text
      .trim()
      .split(/[\s,]+/u)
      .filter(Boolean);
    if (parts.length > 1) {
      const newColors = parts.map((part) =>
        makeColour(fullHex(parseHex(part)))
      );
      form.setFieldValue("colors", newColors);
      form.setFieldValue("selectedId", newColors[0]?.id ?? "");
      save.reset();
    } else {
      update(id, parseHex(text));
    }
  };
  const completeHex = ({ id, hex }: Colour) => {
    if (fullHex(hex) !== hex) {
      update(id, fullHex(hex));
    }
  };
  const remove = (id: string) => {
    const index = values.colors.findIndex((color) => color.id === id);
    const remaining = values.colors.filter((color) => color.id !== id);
    form.setFieldValue("colors", remaining);
    form.setFieldValue(
      "selectedId",
      remaining[Math.min(index, remaining.length - 1)]?.id ?? ""
    );
    save.reset();
  };
  const code = paletteErrorSchema.safeParse(
    save.error instanceof ORPCError ? save.error.code : undefined
  );
  let error = null;
  if (save.isError) {
    error = code.success
      ? paletteErrors[code.data].message
      : "Could not save the palette. Retry.";
  }
  return {
    form,
    values,
    canSubmit: canSubmit && validate({ value: values }) === undefined,
    start,
    startFrom,
    reset: () => {
      form.reset();
      save.reset();
    },
    addColour,
    update,
    changeHex,
    completeHex,
    remove,
    save,
    error,
  };
}
export type PaletteDraft = ReturnType<typeof usePaletteDraft>;

function ColourGrid({
  colors,
  selectedId,
  onSelect,
  saved = false,
}: {
  colors: Colour[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  saved?: boolean;
}) {
  return (
    <ul
      className="ad-colour-grid"
      aria-label={saved ? "Selected palette colors" : "Draft palette colors"}
    >
      {colors.map(({ id, hex }, index) => (
        <li key={id}>
          <button
            type="button"
            className="ad-colour-card"
            aria-pressed={saved ? undefined : id === selectedId}
            onClick={
              onSelect
                ? () => {
                    onSelect(id);
                  }
                : undefined
            }
            disabled={!onSelect}
          >
            <span
              className="ad-colour-fill"
              style={{
                backgroundColor: validHex(fullHex(hex)) ? hex : "transparent",
              }}
            />
            <span className="ad-colour-caption">
              <span>{hex.slice(1).toUpperCase()}</span>
              <span>{String(index + 1).padStart(2, "0")}</span>
            </span>
            <span className="sr-only">
              Color {index + 1}: {hex.toUpperCase()}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function DraftPaletteActions({
  draft,
  onCancel,
  canSave,
  saved,
}: {
  draft: PaletteDraft;
  onCancel: () => void;
  canSave: boolean;
  saved: boolean;
}) {
  return (
    <div className="ad-actions">
      <SaveStatus saved={saved}>
        {draft.values.name.trim() === ""
          ? "Name the palette to save it"
          : undefined}
      </SaveStatus>
      <Button
        variant="secondary"
        type="button"
        disabled={draft.save.isPending}
        onClick={onCancel}
      >
        Cancel
      </Button>
      <Button
        type="submit"
        aria-keyshortcuts={ariaShortcut(saveShortcut)}
        disabled={!canSave || draft.save.isPending}
      >
        {draft.save.isPending ? "Saving…" : "Save palette"}
      </Button>
    </div>
  );
}

function ColourEditor({
  draft,
  colour,
  onCancel,
  canSave,
  saved,
  hexRef,
}: {
  draft: PaletteDraft;
  colour: Colour;
  hexRef: Ref<HTMLInputElement>;
  onCancel: () => void;
  canSave: boolean;
  saved: boolean;
}) {
  const { values, form, save } = draft;
  const full = fullHex(colour.hex);
  const hex = validHex(full) ? full : "#000000";
  return (
    <ColorPicker
      className="ad-colour-editor"
      aria-label="Color editor"
      value={hex}
      space="hsv"
      format="hex"
      disabled={save.isPending}
      onValueChange={(value, details) => {
        if (!validHex(value)) {
          details.cancel();
          return;
        }
        draft.update(colour.id, value.toUpperCase());
      }}
    >
      <div className="ad-colour-selected">
        <h3>
          Color {values.colors.findIndex(({ id }) => id === colour.id) + 1}{" "}
          <span>of {values.colors.length}</span>
        </h3>
        <div className="ad-current-colour" style={{ backgroundColor: hex }}>
          <span>{colour.hex.slice(1).toUpperCase()}</span>
        </div>
        <button
          className="ad-remove"
          type="button"
          disabled={save.isPending}
          onClick={() => {
            draft.remove(colour.id);
          }}
        >
          Remove color
        </button>
      </div>
      <div className="ad-picker">
        <ColorPickerArea className="ad-picker-area">
          <ColorPickerAreaThumb
            className="ad-picker-thumb"
            aria-label="Saturation and brightness"
          />
        </ColorPickerArea>
        <ColorPickerSlider channel="hue" className="ad-hue">
          <ColorPickerSliderThumb className="ad-hue-thumb" aria-label="Hue" />
        </ColorPickerSlider>
      </div>
      <div className="ad-colour-values">
        <div className="ad-hex-label">
          <label htmlFor="ad-hex">Hex</label>
          <span id="ad-hex-hint">or paste a list</span>
        </div>
        <div className="ad-hex-well">
          <span>#</span>
          <Input
            ref={hexRef}
            id="ad-hex"
            aria-label="Hex"
            className="ad-hex-input"
            value={colour.hex.slice(1)}
            aria-invalid={!validHex(full)}
            aria-describedby="ad-hex-hint"
            disabled={save.isPending}
            onChange={(event) => {
              draft.changeHex(colour.id, event.target.value);
            }}
            onBlur={() => {
              draft.completeHex(colour);
            }}
            onPaste={(event) => {
              const text = event.clipboardData.getData("text");
              if (text.trim().split(/[\s,]+/u).length > 1) {
                event.preventDefault();
                draft.changeHex(colour.id, text);
              }
            }}
          />
        </div>
        <span className="ad-rgb-label">RGB</span>
        <ColorPicker
          className="ad-rgb"
          aria-label="RGB channels"
          value={hex}
          space="srgb"
          format="hex"
          disabled={save.isPending}
          onValueChange={(value, details) => {
            if (validHex(value)) {
              draft.update(colour.id, value.toUpperCase());
            } else {
              details.cancel();
            }
          }}
        >
          {(["red", "green", "blue"] as const).map((channel) => (
            <label key={channel}>
              <span>{channel[0]?.toUpperCase()}</span>
              <ColorPickerChannelInput channel={channel} aria-label={channel} />
            </label>
          ))}
        </ColorPicker>
      </div>
      <div className="ad-colour-actions">
        <Button
          size="compact"
          variant="ghost"
          type="button"
          onClick={(event) => {
            const work = event.currentTarget
              .closest("form")
              ?.querySelector<HTMLElement>('[aria-pressed="true"]');
            form.setFieldValue("selectedId", "");
            work?.focus();
          }}
        >
          Hide editor <ChevronDown size={14} />
        </Button>
        <DraftPaletteActions
          draft={draft}
          onCancel={onCancel}
          canSave={canSave}
          saved={saved}
        />
      </div>
    </ColorPicker>
  );
}

function paletteChanged(
  palette: Palette | undefined,
  name: string,
  colors: string[]
) {
  return (
    !palette ||
    name !== palette.name ||
    palette.colors.length !== colors.length ||
    palette.colors.some(
      (hex, index) => hex.toUpperCase() !== colors[index]?.toUpperCase()
    )
  );
}

function PaletteDraftErrors({
  colors,
  error,
}: {
  colors: string[];
  error: string | null;
}) {
  return (
    <>
      {colors.some((hex) => !validHex(fullHex(hex))) && (
        <p className="ad-error" role="alert">
          {paletteErrors.INVALID_COLORS.message}
        </p>
      )}
      {new Set(colors.map((hex) => hex.toUpperCase())).size !==
        colors.length && (
        <p className="ad-error" role="alert">
          Enter distinct colors.
        </p>
      )}
      {error !== null && (
        <p role="alert" className="ad-error">
          {error}
        </p>
      )}
    </>
  );
}

export function PaletteEditor({
  draft,
  palette,
  editing,
  canEdit,
  onEdit,
  onCancel,
}: {
  draft: PaletteDraft;
  palette?: Palette;
  editing: boolean;
  canEdit: boolean;
  onEdit: (colourIndex?: number, name?: string) => void;
  onCancel: () => void;
}) {
  const { form, save } = draft;
  const hexRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const isNew = palette === undefined;
  // A palette made from an image has a name already, ready to be typed over.
  useEffect(() => {
    if (isNew) {
      nameRef.current?.select();
    }
  }, [isNew]);
  const values = editing
    ? draft.values
    : {
        name: palette?.name ?? "",
        colors: palette?.colors.map((hex) => ({ id: hex, hex })) ?? [],
        selectedId: "",
      };
  const selected = values.colors.find(({ id }) => id === values.selectedId);
  const colors = values.colors.map(({ hex }) => hex);
  const changed = paletteChanged(palette, values.name, colors);
  const canSave = editing && changed && draft.canSubmit && !save.isPending;
  const disabled = !canEdit || save.isPending;
  return (
    <form
      className="ad-record"
      aria-label={editing ? "Palette draft" : "Saved palette"}
      data-saved={editing ? undefined : "true"}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) {
          void form.handleSubmit();
        }
      }}
    >
      <header className="ad-record-header">
        <label className="ad-name">
          Palette name
          <Input
            id="palette-name"
            value={values.name}
            placeholder="e.g. Forest"
            ref={nameRef}
            autoFocus={isNew}
            disabled={disabled}
            onChange={(event) => {
              if (editing) {
                save.reset();
                form.setFieldValue("name", event.target.value);
              } else {
                onEdit(undefined, event.target.value);
              }
            }}
          />
        </label>
        <span className="ad-colour-count">
          {colors.length} {colors.length === 1 ? "color" : "colors"}
        </span>
        <Button
          type="button"
          variant="secondary"
          disabled={disabled}
          onClick={() => {
            flushSync(() => {
              if (editing) {
                draft.addColour();
              } else {
                onEdit();
              }
            });
            // The new color is black, so its value is what comes next.
            hexRef.current?.focus();
            hexRef.current?.select();
          }}
        >
          <Plus />
          Add color
        </Button>
      </header>
      <div
        className="ad-work ad-palette-work"
        data-editor-open={selected ? "true" : "false"}
      >
        <ColourGrid
          colors={values.colors}
          selectedId={values.selectedId}
          saved={!editing}
          onSelect={
            disabled
              ? undefined
              : (id) => {
                  if (editing) {
                    form.setFieldValue("selectedId", id);
                  } else {
                    onEdit(values.colors.findIndex((color) => color.id === id));
                  }
                }
          }
        />
        {editing && <PaletteDraftErrors colors={colors} error={draft.error} />}
        {!canEdit && (
          <p className="ad-muted">
            Save or cancel the open palette draft to edit this palette.
          </p>
        )}
      </div>
      {selected ? (
        <div className="ad-dock ad-editor-dock">
          <ColourEditor
            draft={draft}
            colour={selected}
            onCancel={onCancel}
            canSave={canSave}
            saved={!changed}
            hexRef={hexRef}
          />
        </div>
      ) : (
        <div className="ad-dock">
          <PaletteBand colors={colors} />
          {editing ? (
            <DraftPaletteActions
              draft={draft}
              onCancel={onCancel}
              canSave={canSave}
              saved={!changed}
            />
          ) : (
            <>
              <p className="ad-dock-copy">
                Choose {values.name} in Generate, the Image Editor or a Style
                Profile.
              </p>
              <div className="ad-actions">
                <SaveStatus saved />
                <Button disabled>Save palette</Button>
              </div>
            </>
          )}
        </div>
      )}
    </form>
  );
}

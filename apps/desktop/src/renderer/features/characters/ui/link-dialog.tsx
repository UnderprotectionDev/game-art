import {
  CHARACTER_NOTE_MAX_LENGTH,
  MAX_CHARACTER_LINKS,
  trimUnicodeWhitespace,
} from "@gameartcraft/contracts";
import type {
  CharacterLink,
  CharacterLinkKind,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@gameartcraft/ui/components/dialog";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMemo, useState } from "react";

import {
  characterErrorMessage,
  useCharacter,
  useCharacterLinks,
} from "./character-env";
import { linkableAssets, linkKinds } from "./character-model";
import { CharacterPicture } from "./character-picture";

export interface LinkRequest {
  /** Preselects what the new link is. */
  kind?: CharacterLinkKind;
  /** Changes this link in place of adding one. */
  edit?: CharacterLink;
}

function isKind(value: unknown): value is CharacterLinkKind {
  return typeof value === "string" && Object.hasOwn(linkKinds, value);
}

function AssetPicker({
  records,
  value,
  disabled,
  onPick,
}: {
  records: Project["generationRecords"];
  value: string | undefined;
  disabled: boolean;
  onPick: (assetId: string) => void;
}) {
  const { model } = useCharacter();
  const [search, setSearch] = useState("");
  const { assetId } = model.subject;
  const kinds = useMemo(
    () => new Map(model.links.map(({ link }) => [link.assetId, link.kind])),
    [model.links]
  );
  const { shown, total } = useMemo(
    () => linkableAssets(records, assetId, search, kinds),
    [records, assetId, search, kinds]
  );
  return (
    <div className="character-picker">
      <Input
        type="search"
        aria-label="Search approved Assets"
        placeholder="Search approved Assets"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
          }
        }}
      />
      {total === 0 ? (
        <p>
          {search.trim() === ""
            ? "No other approved images yet. Approve one in the Library first."
            : `No approved Asset matches “${search.trim()}”.`}
        </p>
      ) : (
        <ul aria-label="Approved Assets">
          {shown.map((asset) => {
            const linkedAs = kinds.get(asset.assetId);
            return (
              <li key={asset.assetId}>
                <Button
                  variant="ghost"
                  size={null}
                  aria-pressed={asset.assetId === value}
                  disabled={disabled || linkedAs !== undefined}
                  onClick={() => {
                    onPick(asset.assetId);
                  }}
                >
                  <span className="character-well">
                    <CharacterPicture
                      entry={asset.entry}
                      box={{ width: 40, height: 40 }}
                    />
                  </span>
                  <span>
                    <b title={asset.name}>{asset.name}</b>
                    <small>
                      {asset.label}
                      {linkedAs !== undefined &&
                        ` · Linked as ${linkKinds[linkedAs].label}`}
                    </small>
                  </span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {total > shown.length && (
        <p>
          Showing {shown.length} of {total}. Search to see the others.
        </p>
      )}
    </div>
  );
}

function submitLabel(edit: boolean, saving: boolean, character: string) {
  if (saving) {
    return "Saving…";
  }
  return edit ? "Save link" : `Link to ${character}`;
}

function LinkForm({
  request: { kind, edit },
  records,
  onSaved,
  save,
}: {
  request: LinkRequest;
  records: Project["generationRecords"];
  onSaved: (link: CharacterLink) => void;
  save: ReturnType<typeof useCharacterLinks>["link"];
}) {
  const { projectId, model } = useCharacter();
  const { subject } = model;
  const defaultValues: {
    assetId?: string;
    kind?: CharacterLinkKind;
    note: string;
  } = {
    assetId: edit?.assetId,
    kind: edit?.kind ?? kind,
    note: edit?.note ?? "",
  };
  const form = useForm({
    defaultValues,
    onSubmit: ({ value }) => {
      if (value.assetId === undefined || value.kind === undefined) {
        return;
      }
      const note = trimUnicodeWhitespace(
        value.note.replaceAll(/\p{Cc}+/gu, " ")
      );
      const link: CharacterLink = {
        assetId: value.assetId,
        kind: value.kind,
        ...(note !== "" && { note }),
      };
      save.mutate(
        { projectId, assetId: subject.assetId, link },
        {
          onSuccess: () => {
            onSaved(link);
          },
        }
      );
    },
  });
  const values = useSelector(form.store, (state) => state.values);
  const saving = save.isPending;
  if (edit === undefined && model.links.length >= MAX_CHARACTER_LINKS) {
    return (
      <>
        <p role="alert">
          {subject.name} already has {MAX_CHARACTER_LINKS} linked Assets. Select
          one on the card and choose Unlink from its link options to make room.
          The Asset stays in your Library.
        </p>
        <DialogFooter>
          <DialogClose render={<Button type="button" />}>
            Back to card
          </DialogClose>
        </DialogFooter>
      </>
    );
  }
  const complete = values.assetId !== undefined && values.kind !== undefined;
  const note = linkKinds[values.kind ?? "pose"];
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (complete && !saving) {
          void form.handleSubmit();
        }
      }}
    >
      {edit === undefined && (
        <AssetPicker
          records={records}
          value={values.assetId}
          disabled={saving}
          onPick={(assetId) => {
            form.setFieldValue("assetId", assetId);
          }}
        />
      )}
      <ToggleGroup
        aria-label="What it is"
        disabled={saving}
        value={values.kind === undefined ? [] : [values.kind]}
        onValueChange={([next]: unknown[]) => {
          if (isKind(next)) {
            form.setFieldValue("kind", next);
          }
        }}
      >
        {Object.entries(linkKinds).map(([id, { label }]) => (
          <ToggleGroupItem key={id} value={id}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Field>
        <FieldLabel htmlFor="character-link-note">
          {note.note} (optional)
        </FieldLabel>
        <Input
          id="character-link-note"
          size="dialog"
          placeholder={note.example}
          maxLength={CHARACTER_NOTE_MAX_LENGTH}
          value={values.note}
          disabled={saving}
          onChange={(event) => {
            form.setFieldValue("note", event.target.value);
          }}
        />
      </Field>
      {save.error && <p role="alert">{characterErrorMessage(save.error)}</p>}
      <DialogFooter>
        <DialogClose
          render={
            <Button type="button" variant="secondary" disabled={saving} />
          }
        >
          Cancel
        </DialogClose>
        <Button
          type="submit"
          className="min-w-0"
          disabled={!complete || saving}
        >
          <span className="truncate">
            {submitLabel(edit !== undefined, saving, subject.name)}
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Adds a link to the character, or changes one it has. */
export function LinkDialog({
  request,
  records,
  onClose,
  onLinked,
}: {
  request: LinkRequest | undefined;
  records: Project["generationRecords"];
  onClose: () => void;
  onLinked: (link: CharacterLink) => void;
}) {
  const { model } = useCharacter();
  const { link: save } = useCharacterLinks();
  const close = () => {
    save.reset();
    onClose();
  };
  const edited = model.links.find(
    ({ link }) => link.assetId === request?.edit?.assetId
  );
  return (
    <Dialog
      open={request !== undefined}
      onOpenChange={(open) => {
        if (!open && !save.isPending) {
          close();
        }
      }}
    >
      <DialogContent className="character-link-dialog">
        <DialogHeader>
          <DialogTitle>
            {edited
              ? `Edit link to ${edited.asset?.name ?? "Asset"}`
              : "Link an Asset"}
          </DialogTitle>
          <DialogDescription>
            A linked Asset stays its own Asset and keeps its own versions.
          </DialogDescription>
        </DialogHeader>
        {request && (
          <LinkForm
            request={request}
            records={records}
            save={save}
            onSaved={(link) => {
              close();
              onLinked(link);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

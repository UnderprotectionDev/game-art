import type {
  DamagedPalette,
  Project,
  StyleProfile,
} from "@gameartcraft/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@gameartcraft/ui/components/alert";
import { Button } from "@gameartcraft/ui/components/button";
import { toast } from "@gameartcraft/ui/components/sonner";
import { useQuery } from "@tanstack/react-query";
import { FileWarningIcon, Plus } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import {
  EmptyArtDirection,
  PaletteBand,
  SaveStatus,
} from "./art-direction-parts";
import type { PaletteSeed } from "./palette-from-image";
import { isProfileReferenceApproved } from "./profile-reference";
import { PaletteEditor, usePaletteDraft } from "./saved-palettes";
import {
  ProfileEditor,
  useProfileDraft,
  useReferencePreview,
} from "./saved-style-profile";

type Styles = CoreQueryUtils["styles"];
type Jobs = Pick<CoreQueryUtils["jobs"], "referencePreview" | "list">;

interface ArtDirectionProps {
  styles: Styles;
  jobs: Jobs;
  project: Project;
  /** A new value starts a palette, or returns to the one in progress. */
  newPaletteRequest?: { id: number; seed?: PaletteSeed };
  onPaletteSaved?: () => void;
}

function referenceForProfile(
  saved: StyleProfile | null,
  project: Project,
  draftId: string | null
) {
  if (saved?.reference?.revisionId !== draftId) {
    return draftId;
  }
  return isProfileReferenceApproved(saved.reference, project.generationRecords)
    ? draftId
    : null;
}

function useArtDirection({
  styles,
  jobs,
  project,
  newPaletteRequest,
  onPaletteSaved,
}: ArtDirectionProps) {
  const projectId = project.id;
  const palettes = useQuery(
    styles.listPalettes.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
    })
  );
  const profile = useQuery(
    styles.getStyleProfile.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
    })
  );
  const paletteList =
    palettes.isFetchedAfterMount && palettes.isSuccess
      ? palettes.data
      : undefined;
  const available = paletteList?.palettes ?? [];
  const savedProfile =
    profile.isFetchedAfterMount && profile.isSuccess ? profile.data : null;
  const [selection, setSelection] = useState("auto");
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [creatingPalette, setCreatingPalette] = useState(false);
  const newPaletteDraft = usePaletteDraft(styles, projectId, (saved) => {
    setCreatingPalette(false);
    setSelection((selected) => (selected === "draft" ? saved.id : selected));
    onPaletteSaved?.();
  });
  const paletteEdit = usePaletteDraft(styles, projectId);
  const profileDraft = useProfileDraft(styles, projectId, savedProfile, () => {
    setCreatingProfile(false);
  });
  const defaultSelection =
    savedProfile === null ? (available[0]?.id ?? "palettes") : "profile";
  const select = selection === "auto" ? defaultSelection : selection;
  const profileValues =
    savedProfile || creatingProfile ? profileDraft.values : null;
  const profilePalette = available.find(
    ({ id }) => id === profileValues?.paletteId
  );
  const referenceId = referenceForProfile(
    savedProfile,
    project,
    profileValues?.referenceRevisionId ?? null
  );
  const preview = useReferencePreview(jobs, projectId, referenceId);
  const openDraft = (seed?: PaletteSeed) => {
    if (!creatingPalette) {
      if (seed) {
        newPaletteDraft.startFrom(seed);
      } else {
        newPaletteDraft.start();
      }
      setCreatingPalette(true);
    } else if (seed) {
      toast.error("Another palette draft is open.", {
        description: "Save or cancel it first, then use the image colors.",
      });
    }
    setSelection("draft");
  };
  const handleNewPalette = () => {
    openDraft();
  };
  const startRequested = useEffectEvent(() => {
    openDraft(newPaletteRequest?.seed);
  });
  const requestId = newPaletteRequest?.id;
  useEffect(() => {
    if (requestId !== undefined) {
      // oxlint-disable-next-line react/set-state-in-effect -- The editor's request starts a form draft, which cannot happen during render.
      startRequested();
    }
  }, [requestId]);
  const handleStartProfile = () => {
    profileDraft.reset();
    setCreatingProfile(true);
    setSelection("profile");
  };
  const handleCancelNewPalette = () => {
    newPaletteDraft.reset();
    setCreatingPalette(false);
    setSelection(available[0]?.id ?? "palettes");
  };
  const handleCancelProfile = () => {
    profileDraft.reset();
    setCreatingProfile(false);
  };
  return {
    project,
    jobs,
    palettes,
    profile,
    available,
    paletteList,
    savedProfile,
    select,
    setSelection,
    creatingProfile,
    creatingPalette,
    newPaletteDraft,
    paletteEdit,
    profileDraft,
    profileValues,
    profilePalette,
    preview,
    referenceId,
    handleNewPalette,
    handleStartProfile,
    handleCancelNewPalette,
    handleCancelProfile,
  };
}
type ArtDirectionModel = ReturnType<typeof useArtDirection>;

function ProfileRow({ model }: { model: ArtDirectionModel }) {
  const {
    select,
    setSelection,
    profileValues,
    profilePalette,
    preview,
    referenceId,
    creatingProfile,
  } = model;
  let fallback = creatingProfile ? "New profile" : "No profile";
  if (model.profile.isError) {
    fallback = "Profile unavailable";
  }
  const name = profileValues?.name ?? "";
  const artType = profileValues?.artType === "pixelArt" ? "Pixel art" : "HD";
  return (
    <div className="ad-sidebar-group">
      <h2>Style Profile</h2>
      <button
        type="button"
        className="ad-sidebar-row"
        aria-pressed={select === "profile"}
        onClick={() => {
          setSelection("profile");
        }}
      >
        <span className="ad-profile-icon">
          {referenceId !== null && preview.isSuccess ? (
            <img src={preview.data} alt="" />
          ) : (
            <i />
          )}
        </span>
        <span className="ad-row-copy">
          <strong>{name === "" ? fallback : name}</strong>
          <span>
            {profileValues
              ? `${artType}${profilePalette ? ` · ${profilePalette.name}` : ""}`
              : "Optional"}
          </span>
        </span>
        {(creatingProfile ||
          (model.savedProfile && !model.profileDraft.saved)) && (
          <span className="ad-unsaved-dot" />
        )}
      </button>
    </div>
  );
}

function DamagedPalettesNotice({ damaged }: { damaged: DamagedPalette[] }) {
  const count = damaged.length;
  return (
    <output className="block">
      <Alert role="presentation" variant="warning" className="p-3">
        <FileWarningIcon aria-hidden="true" />
        <AlertTitle>
          {count} {count === 1 ? "palette" : "palettes"} unavailable
        </AlertTitle>
        <AlertDescription className="min-w-0">
          <p>Files were left unchanged.</p>
          <ul className="grid gap-2" aria-label="Damaged palettes">
            {damaged.map(({ paletteId, recordPath, reason }) => (
              <li key={paletteId}>
                <div>
                  {reason === "unsupportedVersion"
                    ? "Saved by a newer version of GameArtCraft"
                    : "Record file can't be read"}
                </div>
                <code className="wrap-anywhere">{recordPath}</code>
              </li>
            ))}
          </ul>
        </AlertDescription>
      </Alert>
    </output>
  );
}

function DirectionSidebar({ model }: { model: ArtDirectionModel }) {
  const {
    available,
    creatingPalette,
    select,
    setSelection,
    newPaletteDraft,
    paletteEdit,
    handleNewPalette,
  } = model;
  return (
    <aside className="ad-sidebar" aria-label="Art Direction records">
      <h1>Art Direction</h1>
      <ProfileRow model={model} />
      <div className="ad-sidebar-group ad-palettes-group">
        <button
          type="button"
          className="ad-sidebar-heading"
          onClick={() => {
            setSelection(available[0]?.id ?? "palettes");
          }}
        >
          <span>Palettes</span>
          <span>{available.length + (creatingPalette ? 1 : 0)}</span>
        </button>
        {creatingPalette && (
          <button
            type="button"
            className="ad-sidebar-row"
            aria-pressed={select === "draft"}
            onClick={() => {
              setSelection("draft");
            }}
          >
            <PaletteBand
              mini
              colors={newPaletteDraft.values.colors.map(({ hex }) => hex)}
            />
            <span className="ad-row-copy">
              <strong>
                {newPaletteDraft.values.name || "Untitled palette"}
              </strong>
              <span>
                New · {newPaletteDraft.values.colors.length}{" "}
                {newPaletteDraft.values.colors.length === 1
                  ? "color"
                  : "colors"}
              </span>
            </span>
            <span className="ad-unsaved-dot" />
          </button>
        )}
        {available.map((item) => {
          const editing = paletteEdit.values.editingId === item.id;
          const name = editing ? paletteEdit.values.name : item.name;
          const colors = editing
            ? paletteEdit.values.colors.map(({ hex }) => hex)
            : item.colors;
          return (
            <button
              key={item.id}
              type="button"
              className="ad-sidebar-row"
              title={name || item.name}
              aria-pressed={select === item.id}
              onClick={() => {
                setSelection(item.id);
              }}
            >
              <PaletteBand mini colors={colors} />
              <span className="ad-row-copy">
                <strong>{name || item.name}</strong>
                <span>
                  {colors.length} {colors.length === 1 ? "color" : "colors"}
                </span>
                <span className="sr-only">
                  Select palette {name || item.name}
                </span>
              </span>
              {editing && <span className="ad-unsaved-dot" />}
            </button>
          );
        })}
        {model.paletteList && model.paletteList.damaged.length > 0 && (
          <DamagedPalettesNotice damaged={model.paletteList.damaged} />
        )}
        <button
          type="button"
          className="ad-new-palette"
          disabled={newPaletteDraft.save.isPending}
          onClick={handleNewPalette}
        >
          <Plus size={14} />
          New palette
        </button>
      </div>
    </aside>
  );
}

function DirectionRecord({ model }: { model: ArtDirectionModel }) {
  const {
    project,
    jobs,
    select,
    available,
    savedProfile,
    creatingProfile,
    creatingPalette,
    newPaletteDraft,
    paletteEdit,
    profileDraft,
    handleStartProfile,
    handleCancelNewPalette,
    handleCancelProfile,
    handleNewPalette,
  } = model;
  const profileProps = {
    palettes: model.paletteList?.palettes,
    unsavedPalette: creatingPalette
      ? newPaletteDraft.values.name || "Untitled palette"
      : undefined,
    jobs,
    projectId: project.id,
    records: project.generationRecords,
  };
  if (select === "profile") {
    if (savedProfile || creatingProfile) {
      return (
        <ProfileEditor
          draft={profileDraft}
          profile={savedProfile}
          {...profileProps}
          onCancel={handleCancelProfile}
        />
      );
    }
    return <EmptyArtDirection profile onCreate={handleStartProfile} />;
  }
  const selected = available.find(({ id }) => id === select);
  const creating = creatingPalette && select === "draft";
  const { editingId } = paletteEdit.values;
  if (selected || creating) {
    const editing = editingId === select;
    return (
      <PaletteEditor
        draft={creating ? newPaletteDraft : paletteEdit}
        palette={selected}
        editing={creating || editing}
        canEdit={creating || editing || editingId === undefined}
        onCancel={creating ? handleCancelNewPalette : paletteEdit.reset}
        onEdit={(colourIndex, name) => {
          if (selected) {
            model.setSelection(selected.id);
            paletteEdit.start(selected, colourIndex, name);
          }
        }}
      />
    );
  }
  return <EmptyArtDirection onCreate={handleNewPalette} />;
}

function DirectionContent({ model }: { model: ArtDirectionModel }) {
  const { palettes, profile, select } = model;
  if (select === "draft" && model.creatingPalette) {
    return <DirectionRecord model={model} />;
  }
  const active = select === "profile" ? profile : palettes;
  if (!active.isFetchedAfterMount) {
    return (
      <div className="ad-message">
        <output>Reading Art Direction…</output>
      </div>
    );
  }
  if (select === "profile" && profile.isError) {
    return (
      <div className="ad-message">
        <p role="alert">Could not read the Style Profile.</p>
        <Button
          onClick={() => {
            void profile.refetch();
          }}
        >
          Retry Style Profile
        </Button>
      </div>
    );
  }
  if (select !== "profile" && palettes.isError) {
    return (
      <div className="ad-message">
        {model.newPaletteDraft.save.data?.id === select && <SaveStatus saved />}
        <p role="alert">Could not read saved palettes.</p>
        <Button
          onClick={() => {
            void palettes.refetch();
          }}
        >
          Retry saved palettes
        </Button>
      </div>
    );
  }
  if (active.isSuccess) {
    return <DirectionRecord model={model} />;
  }
  return null;
}

export function ArtDirection(props: ArtDirectionProps) {
  const model = useArtDirection(props);
  return (
    <section className="art-direction" aria-label="Art Direction">
      <DirectionSidebar model={model} />
      <div className="ad-content">
        <DirectionContent model={model} />
      </div>
    </section>
  );
}

import type {
  GodotClipCheckPoint,
  GodotClipCheckResults,
  GodotClipContent,
  GodotClipDelivery,
  GodotClipDeliveryFile,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  RadioGroup,
  RadioGroupItem,
} from "@gameartcraft/ui/components/radio-group";
import { useForm, useSelector } from "@tanstack/react-form";

import { replacedBy, useDelivery } from "./delivery-env";
import {
  CheckInGodotTile,
  CopyButton,
  FootLineTile,
  framesTab,
  LinkedWords,
} from "./delivery-evidence";
import {
  DeliveryFrame,
  DeliveryHistory,
  FromFact,
  PairWell,
  ShowFilesButton,
  useRevisionLabel,
  useSceneRows,
} from "./delivery-frame";
import {
  DeliveryLedger,
  EvidenceTile,
  FactRows,
  RailNote,
  ResultBadge,
} from "./delivery-parts";
import type { LedgerRow } from "./delivery-parts";
import { DeliveryViewer } from "./delivery-viewer";
import type { StripsTab } from "./delivery-viewer";
import {
  animationText,
  changedFiles,
  changeText,
  checkRows,
  count,
  dateText,
  dayText,
  deliveryName,
  folderPath,
  ledgerPath,
  pictureText,
  samePixels,
  stampText,
  atText,
} from "./delivery-words";

function FinishedAnywayNote() {
  return useDelivery().godot.stopping ? (
    <RailNote title="It was already done" tone="info">
      The last file was written before the delivery could stop.
    </RailNote>
  ) : null;
}

const writtenRow = (
  file: GodotClipDeliveryFile,
  written: string,
  readBack: string
): LedgerRow =>
  file.before === "same"
    ? {
        name: ledgerPath(file),
        cells: ["Not written · already right", readBack],
        kind: "same",
      }
    : {
        name: ledgerPath(file),
        cells: [written, readBack],
        kind: "pass",
        label: "Verified",
      };

export function Receipt({
  delivery,
  onCheck,
}: {
  delivery: GodotClipDelivery;
  onCheck: () => void;
}) {
  const { view, place, clipName } = useDelivery();
  const { onBack } = place;
  const revision = useRevisionLabel();
  const { clip, picture, animation, updatedAt, resFolder, deliveryId } =
    delivery;
  const before = replacedBy(view, delivery);
  const name = deliveryName(delivery);
  const kept = before && {
    label: `Before ${name}`,
    note: `${deliveryName(before)} · ${revision(before.clip)} · kept in GameArtCraft`,
    clip: before.clip,
    tone: "muted" as const,
  };
  const tabs: StripsTab[] = [
    {
      name: "On disk now",
      layout: "receipt",
      strips: [
        {
          label: clip.animation,
          note: `${name} · ${revision(clip)} · read from ${picture.resPath}`,
          clip,
          tone: "muted",
        },
        ...(kept ? [{ ...kept, times: false, dim: true }] : []),
      ],
    },
    ...(kept
      ? [{ name: kept.label, layout: "receipt" as const, strips: [kept] }]
      : []),
  ];
  const sceneRows = useSceneRows((names) => [
    "Not written",
    `${names} · same path`,
  ]);
  const changed = changedFiles(delivery).length;
  return (
    <DeliveryFrame
      title="Delivered to Godot"
      summary={`${changed === 0 ? "Both files were already right" : `${count(changed, "file")} written and read back`} · ${stampText(updatedAt)}`}
      last={`Delivery ${name}`}
      viewer={<DeliveryViewer {...{ clip, tabs }} />}
      evidence={<CheckInGodotTile delivery={delivery} />}
      ledger={
        <DeliveryLedger
          title="What was written"
          description={`Read back from disk ${atText(updatedAt)}`}
          count={changeText(delivery)}
          columns={["File", "Written", "Read back from disk", "Result"]}
          nameWidth={270}
          rows={[
            writtenRow(picture, pictureText(clip), samePixels(clip)),
            writtenRow(
              animation,
              animationText(clip),
              `${count(clip.frames.length, "frame")} · all pictures found`
            ),
            ...sceneRows,
          ]}
        />
      }
      heading={`${name} delivered`}
      state={
        <>
          <ResultBadge kind="pass" label="Written and verified on disk" />
          <FactRows
            rows={[
              { label: "From", value: revision(clip) },
              { label: "Folder", value: folderPath(resFolder) },
              ...(delivery.timing === "godot"
                ? [{ label: "Timing", value: "Kept from Godot" }]
                : []),
            ]}
          />
          <FinishedAnywayNote />
        </>
      }
      list={
        <DeliveryHistory>
          {before && changed > 0 && (
            <p className="godot-history-note">
              {deliveryName(before)} stays as a record. Its{" "}
              {before.clip.animation} is no longer on disk.
            </p>
          )}
        </DeliveryHistory>
      }
      actions={
        <>
          <ShowFilesButton main deliveryId={deliveryId} />
          <Button variant="secondary" onClick={onCheck}>
            Record my check
          </Button>
          <CopyButton text={animation.resPath} label="Copy res:// path" />
          <Button variant="secondary" onClick={onBack}>
            Back to {clipName}
          </Button>
        </>
      }
    />
  );
}

const saw = {
  ok: { kind: "pass", label: "OK" },
  problem: { kind: "fail", label: "Problem" },
  unchecked: { kind: "pending", label: "Not checked" },
} as const;

const seen = (
  result: GodotClipCheckResults[GodotClipCheckPoint],
  expected: string
) => ({ ok: expected, problem: "Not as it should be", unchecked: "—" })[result];

const checkedCount = (results: GodotClipCheckResults) =>
  `${Object.values(results).filter((result) => result !== "unchecked").length} of 5 checked`;

type RecordedCheck = NonNullable<GodotClipDelivery["check"]>;

function problemNames(clip: GodotClipContent, results: GodotClipCheckResults) {
  return checkRows(clip)
    .filter(({ point }) => results[point] === "problem")
    .map(({ name }) => name.toLowerCase());
}

export function Checked({
  delivery,
  check: { recordedAt, godotVersion, results },
  onCheck,
}: {
  delivery: GodotClipDelivery;
  check: RecordedCheck;
  onCheck: () => void;
}) {
  const { clip, deliveryId } = delivery;
  const name = deliveryName(delivery);
  const problems = problemNames(clip, results);
  return (
    <DeliveryFrame
      title="Checked in Godot"
      summary={`You recorded this check on ${dayText(recordedAt)} · files have not changed since`}
      viewer={<DeliveryViewer clip={clip} tabs={[framesTab(clip)]} />}
      evidence={
        <>
          <FootLineTile clip={clip} />
          <EvidenceTile title="Who checked">
            <LinkedWords
              words={[
                "You",
                "in",
                `a Godot${godotVersion === null ? "" : ` ${godotVersion}`} project · ${dateText(recordedAt)}`,
              ]}
            />
          </EvidenceTile>
          <EvidenceTile title="What this tells us">
            <p>
              {problems.length === 0
                ? "These files worked in your Godot project once."
                : `Something was wrong in your Godot project: ${problems.join(", ")}.`}{" "}
              You told us, we did not see it ourselves.
            </p>
          </EvidenceTile>
        </>
      }
      ledger={
        <DeliveryLedger
          title="What you saw in Godot"
          description={`Recorded by you, for ${name} only`}
          count={checkedCount(results)}
          columns={["Check", "Should be", "You saw", "Result"]}
          rows={checkRows(clip).map(({ point, name: row, expected }) => ({
            name: row,
            cells: [expected, seen(results[point], expected)],
            ...saw[results[point]],
          }))}
        />
      }
      heading={`${name} delivered`}
      state={
        <>
          <PairWell status="Written and verified on disk" tone="success" />
          <FromFact clip={clip} />
        </>
      }
      actions={
        <>
          <ShowFilesButton main deliveryId={deliveryId} />
          <Button variant="secondary" onClick={onCheck}>
            Edit my check
          </Button>
        </>
      }
      note="A new delivery needs a new check."
    />
  );
}

const nothingChecked: GodotClipCheckResults = {
  import: "unchecked",
  order: "unchecked",
  timing: "unchecked",
  footLine: "unchecked",
  trimmedEdges: "unchecked",
};

const answers = ["ok", "problem", "unchecked"] as const;

/** Asks for what the user saw, on the rows that show it later. */
export function CheckForm({
  delivery,
  onDone,
}: {
  delivery: GodotClipDelivery;
  onDone: () => void;
}) {
  const { godot } = useDelivery();
  const { clip, deliveryId, check } = delivery;
  const name = deliveryName(delivery);
  const saving = godot.check.isPending;
  const form = useForm({
    defaultValues: check?.results ?? nothingChecked,
    onSubmit: ({ value }) => {
      godot.check.mutate({ deliveryId, results: value }, { onSuccess: onDone });
    },
  });
  const results = useSelector(form.store, ({ values }) => values);
  const empty = Object.values(results).every(
    (result) => result === "unchecked"
  );
  return (
    <DeliveryFrame
      title="Record my check"
      summary={`Say what you saw in Godot · for ${name} only`}
      viewer={<DeliveryViewer clip={clip} tabs={[framesTab(clip)]} />}
      evidence={
        <>
          <FootLineTile clip={clip} />
          <CheckInGodotTile delivery={delivery} />
        </>
      }
      ledger={
        <DeliveryLedger
          title="What you saw in Godot"
          description="Leave a row at Not checked when you didn’t look"
          count={checkedCount(results)}
          columns={["Check", "Should be", "You saw"]}
          resultWidth={310}
          rows={checkRows(clip).map(({ point, name: row, expected }) => ({
            name: row,
            cells: [expected],
            kind: "pending",
            choice: (
              <form.Field name={point}>
                {(field) => (
                  <RadioGroup
                    aria-label={row}
                    className="godot-answers"
                    value={field.state.value}
                    disabled={saving}
                    onValueChange={(next) => {
                      const answer = answers.find((each) => each === next);
                      if (answer !== undefined) {
                        field.handleChange(answer);
                      }
                    }}
                  >
                    {answers.map((answer) => (
                      <label key={answer} data-answer={answer}>
                        <RadioGroupItem value={answer} />
                        {saw[answer].label}
                      </label>
                    ))}
                  </RadioGroup>
                )}
              </form.Field>
            ),
          }))}
        />
      }
      heading={`${name} delivered`}
      state={
        <>
          <PairWell status="Written and verified on disk" tone="success" />
          <FromFact clip={clip} />
        </>
      }
      actions={
        <>
          <Button
            disabled={saving || empty}
            focusableWhenDisabled
            onClick={() => {
              void form.handleSubmit();
            }}
          >
            {saving ? "Saving…" : "Save my check"}
          </Button>
          <Button
            variant="secondary"
            disabled={saving}
            onClick={() => {
              godot.check.reset();
              onDone();
            }}
          >
            Cancel
          </Button>
        </>
      }
      note="This is kept in the GameArtCraft project. Nothing is written to Godot."
    />
  );
}

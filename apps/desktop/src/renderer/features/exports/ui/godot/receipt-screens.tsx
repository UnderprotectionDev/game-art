import { Button } from "@gameartcraft/ui/components/button";
import {
  RadioGroup,
  RadioGroupItem,
} from "@gameartcraft/ui/components/radio-group";
import { useForm, useSelector } from "@tanstack/react-form";

import { replacedBy, useDelivery } from "./delivery-env";
import { CopyButton, LinkedWords } from "./delivery-evidence";
import {
  DeliveryFrame,
  DeliveryHistory,
  FromFact,
  PairWell,
  ShowFilesButton,
  useRevisionLabel,
  useSceneRows,
} from "./delivery-frame";
import type { CheckResults, Delivery, DeliveryKind } from "./delivery-kind";
import {
  DeliveryLedger,
  EvidenceTile,
  FactRows,
  RailNote,
  ResultBadge,
} from "./delivery-parts";
import type { LedgerRow } from "./delivery-parts";
import {
  changedFiles,
  changeText,
  count,
  dateText,
  dayText,
  deliveryName,
  folderPath,
  ledgerPath,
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
  file: Delivery["picture"],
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
  delivery: Delivery;
  onCheck: () => void;
}) {
  const { view, place, name: source, kind } = useDelivery();
  const { ReceiptViewer, CheckTile } = kind;
  const { onBack } = place;
  const revision = useRevisionLabel();
  const { content, picture, resource, updatedAt, resFolder, deliveryId } =
    delivery;
  const words = kind.words(content);
  const before = replacedBy(view, delivery);
  const name = deliveryName(delivery);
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
      viewer={<ReceiptViewer {...{ delivery, before }} />}
      evidence={<CheckTile delivery={delivery} />}
      ledger={
        <DeliveryLedger
          title="What was written"
          description={`Read back from disk ${atText(updatedAt)}`}
          count={changeText(delivery)}
          columns={["File", "Written", "Read back from disk", "Result"]}
          nameWidth={270}
          rows={[
            writtenRow(picture, words.picture, words.pictureRead),
            writtenRow(resource, words.resource, words.resourceRead),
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
              { label: "From", value: revision(content) },
              { label: "Folder", value: folderPath(resFolder) },
              ...delivery.facts,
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
              {kind.words(before.content).replaced} is no longer on disk.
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
          <CopyButton text={resource.resPath} label="Copy res:// path" />
          <Button variant="secondary" onClick={onBack}>
            Back to {source}
          </Button>
        </>
      }
    />
  );
}

type Checks = ReturnType<DeliveryKind["words"]>["checks"];

const saw = {
  ok: { kind: "pass", label: "OK" },
  problem: { kind: "fail", label: "Problem" },
  unchecked: { kind: "pending", label: "Not checked" },
} as const;

const seen = (result: CheckResults[string], expected: string) =>
  ({ ok: expected, problem: "Not as it should be", unchecked: "—" })[result];

function checkedCount(results: CheckResults) {
  const all = Object.values(results);
  return `${all.filter((result) => result !== "unchecked").length} of ${all.length} checked`;
}

function problemNames(checks: Checks, results: CheckResults) {
  return checks
    .filter(({ point }) => results[point] === "problem")
    .map(({ name }) => name.toLowerCase());
}

export function Checked({
  delivery,
  check: { recordedAt, godotVersion, results },
  onCheck,
}: {
  delivery: Delivery;
  check: NonNullable<Delivery["check"]>;
  onCheck: () => void;
}) {
  const { kind } = useDelivery();
  const { ContentViewer, CheckedTile } = kind;
  const { content, deliveryId } = delivery;
  const name = deliveryName(delivery);
  const { checks } = kind.words(content);
  const problems = problemNames(checks, results);
  return (
    <DeliveryFrame
      title="Checked in Godot"
      summary={`You recorded this check on ${dayText(recordedAt)} · files have not changed since`}
      viewer={<ContentViewer content={content} />}
      evidence={
        <>
          <CheckedTile content={content} />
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
          rows={checks.map(({ point, name: row, expected }) => ({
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
          <FromFact content={content} />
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

const answers = ["ok", "problem", "unchecked"] as const;

/** Asks for what the user saw, on the rows that show it later. */
export function CheckForm({
  delivery,
  onDone,
}: {
  delivery: Delivery;
  onDone: () => void;
}) {
  const { godot, kind } = useDelivery();
  const { ContentViewer, CheckedTile, CheckTile } = kind;
  const { content, deliveryId, check } = delivery;
  const { checks } = kind.words(content);
  const name = deliveryName(delivery);
  const saving = godot.check.isPending;
  const asked: CheckResults =
    check?.results ??
    Object.fromEntries(checks.map(({ point }) => [point, "unchecked"]));
  const form = useForm({
    defaultValues: asked,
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
      viewer={<ContentViewer content={content} />}
      evidence={
        <>
          <CheckedTile content={content} />
          <CheckTile delivery={delivery} />
        </>
      }
      ledger={
        <DeliveryLedger
          title="What you saw in Godot"
          description="Leave a row at Not checked when you didn’t look"
          count={checkedCount(results)}
          columns={["Check", "Should be", "You saw"]}
          resultWidth={310}
          rows={checks.map(({ point, name: row, expected }) => ({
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
          <FromFact content={content} />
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

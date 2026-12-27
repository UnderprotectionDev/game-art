import { godotTargetErrors } from "@gameartcraft/contracts";
import type { GodotTargetInspection } from "@gameartcraft/contracts";
import { formatPath, plainPath } from "@gameartcraft/ui/lib/data-format";

import { fileManager } from "../../../../file-manager";
import { fileName } from "../export-data";
import { DeliveryLedger, EvidenceTile, FactRows } from "./delivery-parts";
import type { LedgerRow } from "./delivery-parts";

type Inspection = GodotTargetInspection;

export function folderName(path: string) {
  return `${fileName(plainPath(path).replace(/[/\\]+$/u, ""))}/`;
}

export function parentFolder(path: string) {
  const plain = plainPath(path);
  return formatPath(plain.replace(/[^/\\]+[/\\]*$/u, "") || plain, 64);
}

function fullFolder(path: string) {
  return formatPath(path, 96).replace(/[/\\]*$/u, "/");
}

function normalizedPath(path: string) {
  return plainPath(path).replaceAll("\\", "/").replace(/\/+$/u, "");
}

function isInsideFolder(path: string, root: string) {
  const folder = normalizedPath(path);
  const base = normalizedPath(root);
  return /^(?:[a-z]:|\/\/)/iu.test(base)
    ? folder.toLowerCase().startsWith(`${base.toLowerCase()}/`)
    : folder.startsWith(`${base}/`);
}

function FileIcon({ file = false }: { file?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={file ? "M6 3h8l4 4v14H6zM14 3v5h4" : "M3 6h6l2 3h10v10H3z"} />
    </svg>
  );
}

interface FolderRow {
  name: string;
  depth: 0 | 1 | 2;
  kind?: "folder" | "file";
  note?: string;
  tone?: "success" | "info" | "muted" | "danger";
}

function entryRow(
  entry: Inspection["entries"][number],
  inspection: Inspection
): FolderRow {
  const name = entry.kind === "folder" ? `${entry.name}/` : entry.name;
  const row: FolderRow = { name, depth: 1, kind: entry.kind };
  if (entry.name === "project.godot" && inspection.checks.project === "pass") {
    const version =
      inspection.godotVersion === null
        ? "Version not stated"
        : `Godot ${inspection.godotVersion}`;
    return inspection.checks.version === "fail"
      ? { ...row, tone: "danger", note: `Made with ${version}` }
      : { ...row, tone: "success", note: version };
  }
  if (
    inspection.inside !== null &&
    entry.kind === "folder" &&
    name === folderName(inspection.inside)
  ) {
    return { ...row, tone: "success", note: "The Godot project is here" };
  }
  if (inspection.problem !== null) {
    return row;
  }
  if (
    entry.kind === "folder" &&
    name === folderName(inspection.deliveryFolder)
  ) {
    return { ...row, tone: "info", note: "Deliveries are written here" };
  }
  if (entry.kind === "folder" && entry.name === "scenes") {
    return {
      ...row,
      tone: "muted",
      note: "Only searched for our paths, never written",
    };
  }
  if (entry.kind === "folder" && entry.name === "scripts") {
    return { ...row, tone: "muted", note: "Not opened" };
  }
  return row;
}

const rootProblemNotes: Partial<
  Record<NonNullable<Inspection["problem"]>, string>
> = {
  NOT_GODOT_PROJECT: "You chose this · no project.godot here",
  GODOT_ROOT_NOT_WRITABLE: "You chose this · read only",
  GODOT_ROOT_MISSING: "Folder unavailable",
};

function rootRow(inspection: Inspection): FolderRow {
  const row: FolderRow = { name: folderName(inspection.root), depth: 0 };
  if (inspection.problem === null) {
    return { ...row, note: "res://" };
  }
  const note = rootProblemNotes[inspection.problem];
  return note === undefined
    ? { ...row, note: "You chose this" }
    : { ...row, tone: "danger", note };
}

export function FolderTree({
  inspection,
  projectFolder,
}: {
  inspection: Inspection;
  projectFolder: string;
}) {
  const rows: FolderRow[] = [rootRow(inspection)];
  for (const entry of inspection.entries) {
    rows.push(entryRow(entry, inspection));
    if (
      inspection.inside !== null &&
      entry.kind === "folder" &&
      `${entry.name}/` === folderName(inspection.inside)
    ) {
      rows.push({
        name: "project.godot",
        kind: "file",
        depth: 2,
        tone: "success",
        note: "Found one level down",
      });
    }
  }
  const workingFolderNote = isInsideFolder(projectFolder, inspection.root)
    ? "GameArtCraft files · excluded from Godot"
    : "GameArtCraft files · outside Godot";
  return (
    <div className="godot-target-tree">
      <p title={plainPath(inspection.root)}>{parentFolder(inspection.root)}</p>
      <ul aria-label="Folder contents">
        {rows.map(({ name, depth, kind, tone, note }) => (
          <li key={`${depth}-${name}`} data-depth={depth} data-tone={tone}>
            <FileIcon file={kind === "file"} />
            <span title={name}>{name}</span>
            <small>{note}</small>
          </li>
        ))}
        {inspection.problem === null && (
          <li data-depth="0" data-tone="muted">
            <FileIcon />
            <span title={plainPath(projectFolder)}>
              {folderName(projectFolder)}
            </span>
            <small>{workingFolderNote}</small>
          </li>
        )}
      </ul>
    </div>
  );
}

export function FolderExample() {
  return (
    <div className="godot-target-example">
      <div>
        <span>
          <FileIcon /> your-game/
        </span>
        <span>
          <FileIcon file /> <strong>project.godot</strong>
          <small>look for this file</small>
        </span>
      </div>
      <strong>Pick the folder that contains project.godot</strong>
      <p>It is the top folder of your game in Godot, also called res://</p>
    </div>
  );
}

const checkLabels = {
  project: ["Godot project", "project.godot in this folder"],
  access: ["Write access", "Folder can be written"],
  folder: ["Delivery folder", "One fixed folder inside it"],
  version: ["Godot version", "A version we have tested"],
} as const;

type Check = keyof typeof checkLabels;
const checkOrder: readonly Check[] = ["project", "access", "folder", "version"];

function projectReading({ checks, gameName, inside }: Inspection) {
  if (checks.project === "pass") {
    return gameName === null ? "Found" : `Found · “${gameName}”`;
  }
  return inside === null
    ? "No readable project.godot"
    : `Not here · found in ${folderName(inside)}`;
}

function folderReading({
  problem,
  deliveryFolder,
  deliveredFiles,
}: Inspection) {
  const folder = folderName(deliveryFolder);
  if (problem === "DELIVERY_FOLDER_CONFLICT") {
    return "Folder conflict";
  }
  if (problem === "DELIVERY_FOLDER_IGNORED") {
    return ".gdignore found";
  }
  if (problem === "UNSUPPORTED_GODOT_VERSION") {
    return folder;
  }
  return `${folder} · ${deliveredFiles} ${deliveredFiles === 1 ? "file" : "files"} from us`;
}

function readings(inspection: Inspection): Record<Check, string> {
  const { checks, godotVersion, tested } = inspection;
  return {
    project: projectReading(inspection),
    access:
      checks.access === "pass"
        ? "Test file written and removed"
        : "Test file could not be written",
    folder: folderReading(inspection),
    version: `${godotVersion ?? "Version not stated"}${checks.version === "fail" && !tested ? " · not tested" : ""}`,
  };
}

function checkRows(inspection: Inspection | undefined): LedgerRow[] {
  const values = inspection === undefined ? undefined : readings(inspection);
  let order = checkOrder;
  if (inspection?.problem === "UNSUPPORTED_GODOT_VERSION") {
    order = ["version", "project", "access", "folder"];
  } else if (inspection?.problem === "GODOT_ROOT_NOT_WRITABLE") {
    order = ["access", "project", "version", "folder"];
  }
  return order.map((check) => {
    const [name, expected] = checkLabels[check];
    const result = inspection?.checks[check];
    if (result === undefined) {
      return { name, cells: [expected, "—"], kind: "pending" };
    }
    if (result === "unchecked") {
      return {
        name,
        cells: [expected, "—"],
        kind: "unseen",
        label: "Not checked",
        quiet: true,
      };
    }
    const row: LedgerRow = {
      name,
      cells: [expected, values?.[check] ?? "—"],
      kind: result,
    };
    if (check === "version" && result === "pass") {
      return inspection?.tested === true
        ? { ...row, label: "Tested" }
        : { ...row, kind: "old", label: "Not tested" };
    }
    return row;
  });
}

export function TargetChecks({
  inspection,
  checkedAt,
}: {
  inspection?: Inspection;
  checkedAt?: number;
}) {
  const rows = checkRows(inspection);
  const parts = [
    ["fail", "failed"],
    ["pass", "passed"],
    ["old", "not tested"],
    ["unseen", "not checked"],
  ] as const;
  const counts = parts.flatMap(([kind, label]) => {
    const count = rows.filter((row) => row.kind === kind).length;
    return count === 0 ? [] : [`${count} ${label}`];
  });
  const clock =
    checkedAt === undefined
      ? undefined
      : new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
        }).format(checkedAt);
  let description = "Run as soon as a folder is chosen";
  let count = "0 of 4 checked";
  if (inspection !== undefined) {
    description =
      inspection.problem === "NOT_GODOT_PROJECT"
        ? "Stopped at the first problem"
        : `Read from disk${clock === undefined ? "" : ` at ${clock}`}`;
    count = rows.every(({ kind }) => kind === "pass")
      ? "4 of 4 pass"
      : counts.join(" · ");
  }
  return (
    <DeliveryLedger
      title="Checks"
      description={description}
      count={count}
      columns={["Check", "Expected", "Read from disk", "Result"]}
      rows={rows}
    />
  );
}

export function TargetEvidence({
  inspection,
  projectFolder,
}: {
  inspection?: Inspection;
  projectFolder: string;
}) {
  if (inspection === undefined) {
    return (
      <>
        <EvidenceTile title="We will read">
          <p>project.godot, to recognise the project and its Godot version</p>
          <p>Whether the folder can be written</p>
        </EvidenceTile>
        <EvidenceTile title="We will write">
          <p>
            Nothing now. Files are written only when you deliver an approved
            revision.
          </p>
        </EvidenceTile>
        <EvidenceTile title="Stays out of Godot">
          <p>
            Candidates and working files stay in {fullFolder(projectFolder)}.
            Godot will not import them.
          </p>
        </EvidenceTile>
      </>
    );
  }
  const { problem, inside, deliveryFolder, resFolder } = inspection;
  const res = fullFolder(resFolder);
  if (problem === null) {
    return (
      <>
        <EvidenceTile title="One folder, two names">
          <FactRows
            rows={[
              { label: "On disk", value: fullFolder(deliveryFolder) },
              { label: "In Godot", value: res, tone: "info" },
            ]}
          />
        </EvidenceTile>
        <EvidenceTile title="Example">
          <p>An approved Knight will be written as</p>
          <strong className="godot-target-example-path">{res}knight.png</strong>
        </EvidenceTile>
        <EvidenceTile title="Two different art folders">
          <p>
            {folderName(inspection.root)}
            {folderName(deliveryFolder)} is the one Godot sees.{" "}
            {fullFolder(projectFolder)} holds your GameArtCraft work and Godot
            does not import it.
          </p>
        </EvidenceTile>
      </>
    );
  }
  if (problem === "NOT_GODOT_PROJECT" && inside !== null) {
    return (
      <EvidenceTile title={`If you use ${folderName(inside)}`}>
        <FactRows
          rows={[
            {
              label: "On disk",
              value: `${fullFolder(inside)}${folderName(deliveryFolder)}`,
            },
            { label: "In Godot", value: res },
          ]}
        />
        <p className="sr-only">{godotTargetErrors[problem].message}</p>
      </EvidenceTile>
    );
  }
  if (
    problem === "GODOT_ROOT_NOT_WRITABLE" ||
    problem === "UNSUPPORTED_GODOT_VERSION"
  ) {
    const folder = folderName(inspection.root);
    const writeAdvice =
      fileManager === "Finder"
        ? `Allow writing for ${folder} in Finder under Get Info, then check again.`
        : `In File Explorer, open Properties for ${folder} and allow writing on the Security tab, then check again.`;
    return (
      <EvidenceTile title="What to do">
        <p>
          {problem === "UNSUPPORTED_GODOT_VERSION"
            ? "Upgrade the project in Godot, then check again. Until then you can still export PNG files and add them yourself."
            : writeAdvice}
        </p>
        <p className="sr-only">{godotTargetErrors[problem].message}</p>
      </EvidenceTile>
    );
  }
  return (
    <EvidenceTile title="What to do">
      <p>{godotTargetErrors[problem].message}</p>
    </EvidenceTile>
  );
}

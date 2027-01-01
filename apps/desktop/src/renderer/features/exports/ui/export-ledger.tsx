import type { PreparedPng, WrittenPng } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { plainPath } from "@gameartcraft/ui/lib/data-format";
import {
  ArrowUpRightIcon,
  CheckIcon,
  CircleMinusIcon,
  CircleXIcon,
  EqualIcon,
} from "lucide-react";

import { shortId } from "../../editor/ui/workspace/editor-env";
import { sizeLabel } from "../../image-viewer/ui/hd-delivery-summary";
import {
  aspectOf,
  fileName,
  gridLabel,
  numberLabel,
  timeLabel,
} from "./export-data";
import type { ImageFacts, Lens, Size } from "./export-data";

interface CheckRow {
  label: string;
  expected: string;
  value: string;
  lens?: Lens;
  applies: boolean;
}

function alphaRow(
  receipt: WrittenPng | undefined,
  facts: ImageFacts | undefined
): CheckRow {
  const alpha = receipt?.validation.alpha;
  let expected = "Preserve approved alpha";
  let value = "—";
  if (facts !== undefined) {
    const partial =
      facts.partial === 0
        ? "only 0 or 255"
        : `${numberLabel(facts.partial)} partial`;
    expected = `${partial} · ${numberLabel(facts.clear)} clear`;
  }
  if (alpha !== undefined) {
    if (facts !== undefined) {
      value = `${numberLabel(facts.partial)} partial · ${numberLabel(facts.clear)} clear`;
    } else if (alpha.hasPartialAlpha) {
      value = "Partial alpha verified";
    } else {
      value = alpha.hasTransparentPixels ? "Transparency verified" : "Opaque";
    }
  }
  return { label: "Alpha", expected, value, lens: "Alpha", applies: true };
}

function paletteRow(
  preparation: PreparedPng | undefined,
  receipt: WrittenPng | undefined,
  facts: ImageFacts | undefined,
  hd: boolean
): CheckRow {
  const saved = receipt?.validation.paletteId;
  const verified = typeof saved === "string";
  const palette =
    preparation?.palette?.name ?? (verified ? "Saved Palette Lock" : undefined);
  let value = "—";
  if (verified) {
    value = facts?.colors
      ? `${facts.colors.size} colors · 0 px outside`
      : "Saved Palette Lock verified";
  }
  let expected = `${palette ?? ""} · 0 px outside`;
  if (palette === undefined) {
    expected = hd ? "Lock off · HD" : "Lock off";
  }
  return {
    label: "Palette",
    expected,
    value,
    lens: preparation?.palette ? "Palette" : undefined,
    applies: receipt ? verified : palette !== undefined,
  };
}

function blockRow(
  preparation: PreparedPng | undefined,
  receipt: WrittenPng | undefined,
  expected: Size | undefined,
  hd: boolean
): CheckRow {
  const factor = receipt
    ? receipt.validation.blockFactor
    : (preparation?.blockFactor ?? null);
  if (factor === null || expected === undefined) {
    return {
      label: "Pixel grid",
      expected:
        hd || preparation === undefined ? gridLabel(preparation) : "1×1 blocks",
      value: "—",
      applies: false,
    };
  }
  const count = numberLabel((expected.width * expected.height) / factor ** 2);
  return {
    label: `${factor}×${factor} blocks`,
    expected: `${count} uniform blocks`,
    value: receipt ? `${count} of ${count} uniform` : "—",
    lens: "Blocks",
    applies: true,
  };
}

function aspectExpected(expected: Size, hd: boolean, fit: string | undefined) {
  let detail = "no padding or crop";
  if (fit !== undefined) {
    detail = `approved ${fit}`;
  } else if (hd) {
    detail = "source size";
  }
  return `${aspectOf(expected)} · ${detail}`;
}

function decodedValue(actual: Size | undefined, failed: boolean) {
  if (actual) {
    return `${sizeLabel(actual)} · decoded`;
  }
  // The core reports one VALIDATION_FAILED code for any read-back mismatch.
  return failed ? "Did not match approved Revision" : "—";
}

function aspectValue(actual: Size | undefined, hd: boolean) {
  if (!actual) {
    return "—";
  }
  return hd
    ? `${aspectOf(actual)} · ${sizeLabel(actual)}`
    : `${aspectOf(actual)} · ${actual.width} × ${actual.height} canvas`;
}

function rows(
  preparation: PreparedPng | undefined,
  receipt: WrittenPng | undefined,
  facts: ImageFacts | undefined,
  failed: boolean
): CheckRow[] {
  const expected =
    receipt?.targetSize ??
    preparation?.targetSize ??
    preparation?.actualSize ??
    receipt?.actualSize;
  const resize = receipt?.validation.hdResize ?? preparation?.hdResize;
  const hd = preparation?.hd === true || resize !== undefined;
  const actual = receipt?.actualSize;
  return [
    {
      label: "Decode + size",
      expected: expected ? sizeLabel(expected) : "—",
      value: decodedValue(actual, failed),
      lens: "Image",
      applies: true,
    },
    alphaRow(receipt, facts),
    blockRow(preparation, receipt, expected, hd),
    paletteRow(preparation, receipt, facts, hd),
    {
      label: "Aspect",
      expected: expected ? aspectExpected(expected, hd, resize?.fit) : "—",
      value: aspectValue(actual, hd),
      lens: "Image",
      applies: true,
    },
  ];
}

type Verdict = "pass" | "na" | "skipped" | "fail";
const neutral =
  "bg-workbench-label-text/14 text-workbench-label-text gap-1.5 leading-4 [&>svg]:[stroke-width:2.25]";
const verdicts = {
  pass: { label: "Pass", icon: CheckIcon, variant: "export-ready" },
  na: { label: "Doesn’t apply", icon: CircleMinusIcon, className: neutral },
  skipped: { label: "Not checked", icon: CircleMinusIcon, className: neutral },
  fail: {
    label: "Fail",
    icon: CircleXIcon,
    variant: "blocked",
    className: "text-workbench-danger",
  },
} as const;

function checkResult(
  applies: boolean,
  failed: boolean,
  first: boolean
): Verdict {
  if (!applies) {
    return "na";
  }
  if (failed) {
    return first ? "fail" : "skipped";
  }
  return "pass";
}

function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const entry = verdicts[verdict];
  const Icon = entry.icon;
  return (
    <Badge
      variant={"variant" in entry ? entry.variant : "default"}
      className={"className" in entry ? entry.className : undefined}
    >
      <Icon />
      {entry.label}
    </Badge>
  );
}

function recordedLabel(timestamp: string) {
  const date = new Date(timestamp);
  const day = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const time = date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${day} · ${time}`;
}

function ledgerHeading({
  receipt,
  checks,
  writing,
  failed,
  writeFailed,
  receiptFailed,
  historical,
  reopened,
  matches,
  hd,
}: {
  receipt?: WrittenPng;
  checks: CheckRow[];
  writing: boolean;
  failed: boolean;
  writeFailed: boolean;
  receiptFailed: boolean;
  historical: boolean;
  reopened: boolean;
  matches: boolean;
  hd: boolean;
}) {
  const applicable = checks.filter((row) => row.applies).length;
  const missing = checks.length - applicable;
  const pending = `0 / ${applicable} read`;
  if (writing) {
    return {
      title: "Writing → verification",
      description: "Read-back starts only after the write completes",
      count: pending,
      column: "Read from file",
    };
  }
  if (receipt) {
    const id = shortId("E", receipt.exportId);
    const file = fileName(receipt.path);
    const count =
      missing === 0
        ? `${applicable} / ${applicable} pass`
        : `${applicable} pass · ${missing} N/A`;
    if (reopened) {
      return {
        title: `${id} receipt checks`,
        description: `Recorded at ${timeLabel(receipt.exportedAt)} · current file ${matches ? "matches" : "differs from"} recorded hash`,
        count,
        column: "Recorded from file",
      };
    }
    if (historical) {
      return {
        title: `${id} recorded checks`,
        description: `Recorded ${recordedLabel(receipt.exportedAt)} · does not describe current file`,
        count,
        column: "Recorded from file",
      };
    }
    return {
      title: "Verified written PNG",
      description: hd
        ? `${file} · decoded from disk`
        : `${file} decoded from disk at ${timeLabel(receipt.exportedAt)} · checks describe that moment`,
      count,
      column: "Read from file",
    };
  }
  if (receiptFailed) {
    return {
      title: "Export receipt could not be confirmed",
      description: "Check the destination and export receipts before retrying",
      count: "Unconfirmed",
      column: "Read from file",
    };
  }
  if (writeFailed) {
    return {
      title: "PNG was not written",
      description: "No file to verify · retry or choose another path",
      count: "0 read",
      column: "Read from file",
    };
  }
  if (failed) {
    return {
      title: "Written file did not decode to the Revision",
      description: "No successful Export receipt was created",
      count: "1 failed",
      column: "Read from file",
    };
  }
  return {
    title: "Will verify written PNG",
    description: "Read back from disk after writing · not from this preview",
    count: pending,
    column: "Read from file",
  };
}

export function ExportLedger({
  preparation,
  receipt,
  facts,
  writing,
  verificationFailed,
  writeFailed = false,
  receiptFailed = false,
  historical,
  reopened,
  showRecordedLenses,
  onLens,
}: {
  preparation?: PreparedPng;
  receipt?: WrittenPng;
  facts?: ImageFacts;
  writing: boolean;
  verificationFailed: boolean;
  writeFailed?: boolean;
  receiptFailed?: boolean;
  historical: boolean;
  reopened: boolean;
  showRecordedLenses: boolean;
  onLens: (lens: Lens) => void;
}) {
  const failed = verificationFailed && receipt === undefined && !writing;
  const checks = rows(
    preparation,
    receipt,
    facts?.reducedPrecision === true ? undefined : facts,
    failed
  );
  const hd =
    preparation?.hd === true ||
    (receipt?.validation.hdResize ?? preparation?.hdResize) !== undefined;
  const checked = receipt !== undefined || failed;
  const { title, description, count, column } = ledgerHeading({
    receipt,
    checks,
    writing,
    failed,
    writeFailed,
    receiptFailed,
    historical,
    reopened,
    // When reopened, the workspace passes the byte match as this flag.
    matches: showRecordedLenses,
    hd,
  });
  return (
    <section className="export-ledger" aria-label="PNG validation">
      <header>
        <h2>{title}</h2>
        <p>{description}</p>
        <span
          data-failed={failed ? "true" : undefined}
          data-writing={writing ? "true" : undefined}
        >
          {count}
        </span>
      </header>
      {receipt && (
        <div className="export-receipt-identity">
          <strong>
            Recorded PNG · {shortId("R", receipt.revision.revisionId)} ·{" "}
            {sizeLabel(receipt.actualSize)}
          </strong>
          <code>{plainPath(receipt.path)}</code>
        </div>
      )}
      {checked && (
        <table>
          <thead>
            <tr>
              {["Check", "Expected", column, "Result", "Lens"].map((name) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {checks.map(({ label, expected, value, lens, applies }, index) => {
              const verdict = checkResult(applies, failed, index === 0);
              return (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{expected}</td>
                  <td
                    data-failed={verdict === "fail" ? "true" : undefined}
                    data-empty={value === "—" ? "true" : undefined}
                  >
                    {value}
                  </td>
                  <td>
                    <VerdictBadge verdict={verdict} />
                  </td>
                  <td data-empty={lens ? undefined : "true"}>
                    {lens ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={
                          !showRecordedLenses &&
                          (lens === "Blocks" || lens === "Palette")
                        }
                        aria-label={`View ${label} in ${lens} lens`}
                        onClick={() => {
                          onLens(lens);
                        }}
                      >
                        {lens}
                      </Button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

function compareGrid(preparation: PreparedPng | undefined) {
  if (!preparation || preparation.hd) {
    return gridLabel(preparation);
  }
  const factor = preparation.blockFactor ?? 1;
  const { width, height } = preparation.actualSize;
  const grid =
    width === height
      ? `${width / factor} px grid`
      : `${width / factor} × ${height / factor} px grid`;
  return `${grid} · ${factor === 1 ? "1×" : `${factor}×${factor} blocks`}`;
}

function shortPath(path: string) {
  const parts = path.split(/[\\/]/u).filter(Boolean);
  return parts.length > 3 ? `…/${parts.slice(-3).join("/")}` : path;
}

function scaleChange(before: Size, after: Size | undefined) {
  const factor = after ? after.width / before.width : 0;
  return Number.isInteger(factor) &&
    factor > 1 &&
    after?.height === before.height * factor
    ? `×${factor}`
    : undefined;
}

interface Change {
  label: string;
  old: string;
  value: string;
  change?: string;
  title?: [string, string];
}

export function ComparisonLedger({
  previous,
  preparation,
  previousPreparation,
  before,
  after,
  replacing,
  active = false,
}: {
  previous: WrittenPng;
  preparation?: PreparedPng;
  previousPreparation?: PreparedPng;
  before: string;
  after: string;
  replacing: boolean;
  active?: boolean;
}) {
  const asset = shortId("A", previous.revision.assetId);
  const id = shortId("E", previous.exportId);
  const selected = `${active ? "Active" : "Selected"} ${after}`;
  const changes: Change[] = [
    {
      label: "Revision",
      old: `${asset}/${before}`,
      value: replacing ? `${asset}/${after}` : `${after} prepared`,
      change: before === after ? undefined : "Changes",
    },
    {
      label: "Size",
      old: sizeLabel(previous.actualSize),
      value: preparation ? sizeLabel(preparation.actualSize) : "—",
      change: scaleChange(previous.actualSize, preparation?.actualSize),
    },
    {
      label: "Pixel grid",
      old: compareGrid(previousPreparation),
      value: compareGrid(preparation),
    },
    {
      label: "Palette",
      old: previousPreparation?.palette?.name ?? "Off",
      value: preparation?.palette?.name ?? "Off",
    },
    {
      label: "Path",
      old: shortPath(previous.path),
      value: shortPath(previous.path),
      title: [previous.path, previous.path],
    },
  ];
  const changed = changes.filter(({ old, value }) => old !== value).length;
  return (
    <section className="export-ledger" aria-label="Compare exports">
      <header>
        <h2>{replacing ? "What replacing changes" : "Previous vs active"}</h2>
        <p>
          {replacing
            ? `${id} on record vs this export · nothing written yet`
            : `${id} record compared with ${active ? "active" : "selected"} ${after}`}
        </p>
        <span>
          {changed} {changed === 1 ? "change" : "changes"} ·{" "}
          {changes.length - changed} same
        </span>
      </header>
      <table>
        <thead>
          <tr>
            {[
              "Property",
              `${id} on record`,
              replacing ? "This export" : `${selected} · prepared`,
              "Change",
            ].map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {changes.map(({ label, old, value, change, title }) => {
            const same = old === value;
            let badge = same ? "Same" : (change ?? "Changes");
            if (same && label === "Path") {
              badge = replacing ? "Same · on replace" : "Same · unchanged";
            }
            return (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td title={title?.[0] ?? old}>{old}</td>
                <td
                  title={title?.[1] ?? value}
                  data-changed={same ? undefined : "true"}
                >
                  {value}
                </td>
                <td>
                  {same ? (
                    <Badge className={verdicts.na.className}>
                      <EqualIcon />
                      {badge}
                    </Badge>
                  ) : (
                    <Badge variant="info">
                      <ArrowUpRightIcon />
                      {badge}
                    </Badge>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

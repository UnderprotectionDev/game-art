import type { HdResizeRecipe, PreparedPng } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { CSSProperties } from "react";

import { shortId } from "../../editor/ui/workspace/editor-env";
import { sameSize, sizeLabel } from "../../image-viewer/ui/hd-delivery-summary";
import { aspectOf, gridLabel, numberLabel } from "./export-data";
import type { ImageFacts, Lens, Size } from "./export-data";
import { ExportArt } from "./export-preview";
import type { ExportFrame } from "./export-preview";

const sides = ["top", "right", "bottom", "left"] as const;

function dimensions({ width, height }: Size) {
  return `${width} × ${height}`;
}

function fitStyle({ width, height }: Size): CSSProperties {
  return { aspectRatio: `${width} / ${height}` };
}

function contentSize(frame: ExportFrame): Size | undefined {
  const margins = frame.facts?.margins;
  return margins === undefined
    ? undefined
    : {
        width: frame.size.width - margins.left - margins.right,
        height: frame.size.height - margins.top - margins.bottom,
      };
}

function scaleLabel(scale: number) {
  return `${Number(scale.toFixed(2))}×`;
}

function edgeChange(amount: number, edges: string, change: string) {
  return amount % 2 === 0
    ? `${amount / 2} px ${change} at ${edges}`
    : `${amount} px ${change} across ${edges}`;
}

function resizeSentence(recipe: HdResizeRecipe) {
  const { sourceSize, inputSize, fittedSize, targetSize, fit } = recipe;
  const scale = fittedSize.width / inputSize.width;
  const parts = [
    scale === 1
      ? "Original sampling"
      : `${scaleLabel(scale)} local smooth resample`,
  ];
  const width = Math.abs(fittedSize.width - targetSize.width);
  const height = Math.abs(fittedSize.height - targetSize.height);
  const change = fit === "cover" ? "cropped" : "transparent padding";
  const suffix = fit === "cover" ? " after scaling" : "";
  if (height > 0) {
    parts.push(`${edgeChange(height, "top and bottom", change)}${suffix}`);
  }
  if (width > 0) {
    parts.push(`${edgeChange(width, "left and right", change)}${suffix}`);
  }
  const input = sameSize(sourceSize, inputSize)
    ? ""
    : ` Preparation input ${sizeLabel(inputSize)}.`;
  return `${parts.join(" · ")}.${input}`;
}

function SectionHeader({ title, aside }: { title: string; aside?: string }) {
  return (
    <header>
      <h2>{title}</h2>
      {aside !== undefined && <span>{aside}</span>}
    </header>
  );
}

function TrueSize({ frame }: { frame: ExportFrame }) {
  return (
    <section>
      <SectionHeader
        title="True size"
        aside={frame.hd ? "1:1 · centre crop" : "1 screen px = 1 file px"}
      />
      {frame.hd ? (
        <div className="export-hd-size">
          <div className="export-crop">
            <ExportArt frame={frame} trueSize />
          </div>
          <figure>
            <div style={fitStyle(frame.size)}>
              <ExportArt frame={frame} />
            </div>
            <figcaption>Whole · Fit</figcaption>
          </figure>
        </div>
      ) : (
        <>
          <div className="export-size-tiles">
            {["dark", "mid", "light"].map((value) => (
              <div key={value} data-ground={value}>
                <ExportArt frame={frame} trueSize />
              </div>
            ))}
          </div>
          <p>Same pixels on dark, mid and light ground</p>
        </>
      )}
    </section>
  );
}

function AlphaCounts({ facts }: { facts: ImageFacts }) {
  return (
    <p className="export-alpha-counts">
      <span data-tone="clear">
        <i aria-hidden="true" />
        <b>{numberLabel(facts.clear)}</b> clear
      </span>
      <span data-tone="solid">
        <i aria-hidden="true" />
        <b>{numberLabel(facts.solid)}</b> solid
      </span>
    </p>
  );
}

function alphaNote(facts: ImageFacts, recordedAt: string | undefined) {
  if (recordedAt !== undefined) {
    return `Recorded alpha at ${recordedAt}’s write · not the current PNG`;
  }
  if (facts.partial === 0) {
    return "Every pixel is α 0 or 255.";
  }
  return facts.solid === 0 && facts.reducedPrecision !== true
    ? "No fully opaque pixels. Compare the image on light and dark backgrounds."
    : "The image includes partial alpha.";
}

function AlphaEvidence({
  frame,
  decoded,
  recordedAt,
  onLens,
}: {
  frame: ExportFrame;
  decoded: boolean;
  recordedAt?: string;
  onLens: (lens: Lens) => void;
}) {
  const { facts } = frame;
  return (
    <section>
      <header>
        <h2>Alpha</h2>
        {frame.hd ? (
          <span>{decoded ? "Decoded RGBA" : "Prepared RGBA"}</span>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            aria-label="Open lens · Alpha"
            onClick={() => {
              onLens("Alpha");
            }}
          >
            Open lens
          </Button>
        )}
      </header>
      <div className="export-alpha">
        <div
          className="export-silhouette"
          style={frame.hd ? fitStyle(frame.size) : undefined}
        >
          <ExportArt frame={frame} />
        </div>
        {facts ? (
          <div>
            {frame.hd ? (
              <dl>
                {(["clear", "partial", "solid"] as const).map((key) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{numberLabel(facts[key])}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <>
                <p>
                  <strong>{numberLabel(facts.partial)}</strong> partial-alpha
                  pixels
                </p>
                <AlphaCounts facts={facts} />
                <p className="export-alpha-note">
                  {alphaNote(facts, recordedAt)}
                </p>
              </>
            )}
          </div>
        ) : (
          <p>Reading preview alpha…</p>
        )}
      </div>
      {facts?.reducedPrecision === true && (
        <p>Counts describe the 8-bit preview.</p>
      )}
      {frame.hd && facts && (
        <p>
          {facts.partial > 0
            ? "Partial alpha is preserved in HD."
            : "No partial alpha in HD."}
        </p>
      )}
    </section>
  );
}

function HdPreparation({
  frame,
  preparation,
}: {
  frame: ExportFrame;
  preparation: PreparedPng;
}) {
  const { hdResize } = preparation;
  return (
    <section>
      <SectionHeader title="Preparation" />
      <strong className="export-evidence-recipe">
        {aspectOf(frame.size)} ·{" "}
        {hdResize ? `approved ${hdResize.fit}` : "source size"}
      </strong>
      <p>
        {hdResize
          ? resizeSentence(hdResize)
          : "Original dimensions retained · no padding, crop or local resize."}
      </p>
      <p className="export-evidence-aside">
        Pixel grid and palette lock do not apply.
      </p>
    </section>
  );
}

function PaletteEvidence({
  frame,
  preparation,
  onLens,
}: {
  frame: ExportFrame;
  preparation: PreparedPng;
  onLens: (lens: Lens) => void;
}) {
  const { palette } = preparation;
  const counts = frame.facts?.colors;
  if (frame.hd) {
    return <HdPreparation frame={frame} preparation={preparation} />;
  }
  const recipe = (
    <section>
      <SectionHeader title="Preparation" />
      <strong className="export-evidence-recipe">
        {gridLabel(preparation)}
      </strong>
      {palette === null && <p>Palette Lock is off.</p>}
    </section>
  );
  if (palette === null) {
    return recipe;
  }
  const allowed = new Set(palette.colors.map((color) => color.toLowerCase()));
  const used =
    counts === undefined
      ? undefined
      : [...counts].filter(([color]) => allowed.has(color)).length;
  const outside =
    counts === undefined
      ? undefined
      : [...counts].reduce(
          (sum, [color, count]) => sum + (allowed.has(color) ? 0 : count),
          0
        );
  const total = frame.facts ? frame.facts.solid + frame.facts.partial : 0;
  return (
    <>
      {recipe}
      <section>
        <header>
          <h2 title={palette.name}>{palette.name}</h2>
          {used !== undefined && (
            <span>
              {used} / {palette.colors.length} used ·{" "}
              {numberLabel(outside ?? 0)} outside
            </span>
          )}
          <Button
            size="sm"
            variant="secondary"
            aria-label="Open lens · Palette"
            onClick={() => {
              onLens("Palette");
            }}
          >
            Open lens
          </Button>
        </header>
        <ul className="export-swatches" aria-label="Saved palette colors">
          {palette.colors.map((color) => {
            const count = counts?.get(color.toLowerCase()) ?? 0;
            const text =
              count === 0 ? "—" : `${((count / total) * 100).toFixed(1)}%`;
            return (
              <li
                key={color}
                data-used={count > 0}
                title={`${color} · ${count} pixels`}
              >
                <span style={{ backgroundColor: color }} />
                {text}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

function usedColors(
  facts: ImageFacts | undefined,
  palette: NonNullable<PreparedPng["palette"]>
) {
  const counts = facts?.colors;
  return counts === undefined
    ? undefined
    : palette.colors
        .map((color) => ({
          color,
          count: counts.get(color.toLowerCase()) ?? 0,
        }))
        .filter(({ count }) => count > 0)
        .toSorted((a, b) => b.count - a.count);
}

function clearShare(facts: ImageFacts) {
  const total = facts.clear + facts.partial + facts.solid;
  return total === 0 ? "0.0" : ((facts.clear / total) * 100).toFixed(1);
}

function UnchangedFacts({
  frame,
  previous,
  palette,
}: {
  frame: ExportFrame;
  previous: ExportFrame;
  palette?: PreparedPng["palette"];
}) {
  const current = frame.facts;
  const before = previous.facts;
  const colors = palette ? usedColors(current, palette) : undefined;
  const previousColors = palette ? usedColors(before, palette) : undefined;
  const aspect = aspectOf(frame.size);
  const chips = [
    palette &&
      colors !== undefined &&
      colors.length === previousColors?.length && (
        <span key="palette">
          <span className="export-fact-stripes" aria-hidden="true">
            {colors.slice(0, 5).map(({ color }) => (
              <i key={color} style={{ backgroundColor: color }} />
            ))}
          </span>
          {palette.name} · {colors.length} used
        </span>
      ),
    current && before && current.partial === before.partial && (
      <span key="partial">{numberLabel(current.partial)} partial-alpha px</span>
    ),
    current && before && clearShare(current) === clearShare(before) && (
      <span key="clear">{clearShare(current)}% clear</span>
    ),
    aspect === aspectOf(previous.size) && (
      <span key="aspect">
        {aspect}
        {frame.size.width === frame.size.height ? " square" : ""}
      </span>
    ),
  ].filter(Boolean);
  return chips.length === 0 ? null : (
    <section>
      <SectionHeader title="Unchanged" />
      <div className="export-fact-chips">{chips}</div>
    </section>
  );
}

function marginNote(previous: ExportFrame, frame: ExportFrame) {
  const before = previous.facts?.margins;
  const after = frame.facts?.margins;
  if (before === undefined || after === undefined) {
    return "Transparent edges measured from each approved Revision.";
  }
  const scale = frame.size.width / previous.size.width;
  const scaled =
    frame.size.height === previous.size.height * scale &&
    sides.every((side) => after[side] === before[side] * scale);
  let lead = "Margins changed between the two images";
  if (scaled) {
    lead =
      scale === 2
        ? "Margins doubled with the art"
        : `Margins scaled ${scaleLabel(scale)} with the art`;
  }
  return after.bottom === before.bottom
    ? `${lead} · bottom stays ${after.bottom} px, so a bottom-centre origin lines up as before`
    : lead;
}

function ComparisonFacts({
  frame,
  previous,
  revision,
  palette,
}: {
  frame: ExportFrame;
  previous: ExportFrame;
  revision: string;
  palette?: PreparedPng["palette"];
}) {
  const previousLabel = shortId("E", previous.identity);
  const previousContent = contentSize(previous);
  const currentContent = contentSize(frame);
  const before = previous.facts?.margins;
  const after = frame.facts?.margins;
  return (
    <>
      <section>
        <SectionHeader
          title="True size"
          aside={`${previousLabel} → ${revision} · 1×`}
        />
        <div className="export-size-tiles export-size-pairs">
          {["dark", "light"].map((ground) => (
            <div key={ground} data-ground={ground}>
              <ExportArt frame={previous} trueSize />
              <ExportArt frame={frame} trueSize />
            </div>
          ))}
        </div>
        <p>
          Canvas {dimensions(previous.size)} → {sizeLabel(frame.size)}
          {previousContent && currentContent && (
            <>
              {" "}
              · content {dimensions(previousContent)} →{" "}
              {sizeLabel(currentContent)}
            </>
          )}
        </p>
      </section>
      <section>
        <SectionHeader title="Empty margin" aside="px around the art" />
        <table className="export-margins">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Source</span>
              </th>
              {sides.map((side) => (
                <th
                  key={side}
                  scope="col"
                  data-kept={
                    before !== undefined && before[side] === after?.[side]
                  }
                >
                  {side}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              { key: "previous", label: previousLabel, side: previous },
              { key: "current", label: revision, side: frame },
            ].map(({ key, label, side }) => (
              <tr key={key} data-row={key}>
                <th scope="row">{label}</th>
                {sides.map((edge) => {
                  const value = side.facts?.margins?.[edge];
                  const kept =
                    before !== undefined && before[edge] === after?.[edge];
                  return (
                    <td
                      key={edge}
                      data-kept={kept}
                      data-changed={
                        key === "current" && before !== undefined && !kept
                      }
                    >
                      {value ?? "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p>{marginNote(previous, frame)}</p>
      </section>
      <UnchangedFacts frame={frame} previous={previous} palette={palette} />
    </>
  );
}

function ReadBackMatch({
  frame,
  exportLabel,
  reopened,
}: {
  frame: ExportFrame;
  exportLabel?: string;
  reopened: boolean;
}) {
  const pixels = numberLabel(frame.size.width * frame.size.height);
  let aside = "prepared vs decoded";
  if (reopened) {
    aside =
      exportLabel === undefined
        ? "Matches receipt hash"
        : `Matches ${exportLabel} hash`;
  }
  return (
    <section>
      <SectionHeader
        title={reopened ? "Current file" : "Read-back match"}
        aside={aside}
      />
      <div className="export-match">
        <figure>
          <div>
            <ExportArt frame={frame} trueSize />
          </div>
          <figcaption>Prepared</figcaption>
        </figure>
        <span aria-hidden="true">−</span>
        <figure>
          <div>
            <ExportArt frame={frame} trueSize />
          </div>
          <figcaption>Decoded</figcaption>
        </figure>
        <span aria-hidden="true">=</span>
        <figure data-difference="none">
          <div>0 px</div>
          <figcaption>Difference</figcaption>
        </figure>
      </div>
      <p className="export-match-summary">
        <strong>
          {pixels} / {pixels}
        </strong>{" "}
        pixels identical · 0 changed
      </p>
    </section>
  );
}

function SamePathWrites({
  frame,
  replacement,
  exportLabel,
  revision,
}: {
  frame: ExportFrame;
  replacement: ExportFrame;
  exportLabel?: string;
  revision?: string;
}) {
  const written =
    exportLabel !== undefined && revision !== undefined
      ? `${exportLabel} · ${revision}`
      : frame.label;
  return (
    <section>
      <SectionHeader title="Same path · two writes" aside="Known history" />
      <div className="export-match export-match-history">
        <figure>
          <div>
            <ExportArt frame={frame} trueSize />
          </div>
          <figcaption>
            <strong>
              {written} · {dimensions(frame.size)}
            </strong>
            Previous write
          </figcaption>
        </figure>
        <figure data-replaced="true">
          <div>
            <ExportArt frame={replacement} trueSize />
          </div>
          <figcaption>
            <strong>
              {replacement.label} · {dimensions(replacement.size)}
            </strong>
            Replaced at this path
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

export function ExportEvidence({
  frame,
  previous,
  historicalReplacement,
  matches,
  recorded,
  reopened,
  preparation,
  exportLabel,
  revision,
  onLens,
}: {
  frame: ExportFrame;
  previous?: ExportFrame;
  historicalReplacement?: ExportFrame;
  matches: boolean;
  recorded: boolean;
  reopened: boolean;
  preparation?: PreparedPng;
  /** Short id of the written Export, e.g. `E-02`. */
  exportLabel?: string;
  /** Label of the selected Revision, e.g. `R2`. */
  revision?: string;
  onLens: (lens: Lens) => void;
}) {
  let first = <TrueSize frame={frame} />;
  if (historicalReplacement) {
    first = (
      <SamePathWrites
        frame={frame}
        replacement={historicalReplacement}
        exportLabel={exportLabel}
        revision={revision}
      />
    );
  } else if (recorded && !frame.hd && matches) {
    first = (
      <ReadBackMatch
        frame={frame}
        exportLabel={exportLabel}
        reopened={reopened}
      />
    );
  }
  return (
    <div
      className="export-evidence"
      data-hd={frame.hd}
      data-view={previous ? "comparison" : undefined}
      aria-label="Image evidence"
    >
      {previous ? (
        <ComparisonFacts
          frame={frame}
          previous={previous}
          revision={revision ?? "Selected"}
          palette={preparation?.palette}
        />
      ) : (
        <>
          {first}
          <AlphaEvidence
            frame={frame}
            decoded={recorded}
            recordedAt={historicalReplacement ? exportLabel : undefined}
            onLens={onLens}
          />
          {preparation && (
            <PaletteEvidence
              frame={frame}
              preparation={preparation}
              onLens={onLens}
            />
          )}
        </>
      )}
    </div>
  );
}

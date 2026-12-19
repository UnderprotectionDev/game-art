import { useState } from "react";

import type { Tool } from "./editor-dock";
import { inspect } from "./pixel-tools";
import type { Settings } from "./pixel-tools";

export function StudioInspector({
  tool,
  settings,
  update,
  source,
  edited,
  palette,
  actualSize,
}: {
  tool: Tool;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  source: ImageData | null;
  edited: ImageData | null;
  palette: string[];
  actualSize: () => void;
}) {
  const [selected, setSelected] = useState("");
  const input = inspect(source);
  const result = inspect(edited);
  const color = selected || input.colors[0] || "#000000";
  const mapped = settings.mappings[color];
  const ranges =
    tool === "Grid" ? (["pitchX", "pitchY", "x", "y"] as const) : [];
  const labels = {
    pitchX: "Pitch X",
    pitchY: "Pitch Y",
    x: "Offset X",
    y: "Offset Y",
  };
  return (
    <div className="inspector">
      {tool === "Inspect" && (
        <div className="facts">
          <button type="button" onClick={actualSize}>
            1:1
          </button>
          <span>{result.colors.length} colours</span>
          <span>{result.clear} clear</span>
          <span>{result.partial} translucent</span>
          {palette.length > 0 && (
            <span>
              {input.colors.filter((c) => !palette.includes(c)).length} →{" "}
              {result.colors.filter((c) => !palette.includes(c)).length} outside
              palette
            </span>
          )}
          {result.clear === 1024 && <strong>Empty result</strong>}
        </div>
      )}
      {tool === "Grid" && (
        <div className="facts">
          {["Pad", "Crop"].map((framing) => (
            <button
              type="button"
              key={framing}
              aria-pressed={settings.framing === framing}
              onClick={() => {
                update({ framing });
              }}
            >
              {framing}
            </button>
          ))}
          {ranges.map((key) => {
            const pitch = key.startsWith("pitch");
            return (
              <label key={key}>
                {labels[key]} {settings[key]}
                {pitch ? "%" : "px"}
                <input
                  type="range"
                  aria-label={labels[key]}
                  min={pitch ? 50 : -16}
                  max={pitch ? 150 : 16}
                  value={settings[key]}
                  onChange={(e) => {
                    update({ [key]: Number(e.target.value) });
                  }}
                />
              </label>
            );
          })}
        </div>
      )}
      {(tool === "Cutout" || tool === "Variant") && (
        <>
          <div className="ink-list">
            {input.colors.slice(0, 18).map((c) => (
              <button
                key={c}
                type="button"
                title={c}
                aria-label={`Sample ${c}`}
                aria-pressed={
                  tool === "Cutout" ? settings.key === c : color === c
                }
                style={{ background: c }}
                onClick={() => {
                  if (tool === "Cutout") {
                    update({ key: c });
                  } else {
                    setSelected(c);
                  }
                }}
              />
            ))}
          </div>
          {tool === "Cutout" ? (
            <div className="facts">
              <label>
                Remove{" "}
                <input
                  type="color"
                  aria-label="Background color"
                  value={settings.key || color}
                  onChange={(e) => {
                    update({ key: e.target.value });
                  }}
                />
              </label>
              <label>
                Tolerance {settings.tolerance}
                <input
                  type="range"
                  min="0"
                  max="255"
                  value={settings.tolerance}
                  onChange={(e) => {
                    update({ tolerance: Number(e.target.value) });
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  update({ key: settings.key ? "" : color });
                }}
              >
                {settings.key ? "Restore background" : "Remove sampled colour"}
              </button>
              <span>{result.clear} clear pixels</span>
            </div>
          ) : (
            <div className="facts">
              <label>
                From{" "}
                <input
                  aria-label="Source color"
                  type="color"
                  value={color}
                  onChange={(e) => {
                    setSelected(e.target.value);
                  }}
                />
              </label>
              <label>
                To{" "}
                <input
                  aria-label="Target color"
                  type="color"
                  value={mapped ?? color}
                  onChange={(e) => {
                    update({
                      mappings: {
                        ...settings.mappings,
                        [color]: e.target.value,
                      },
                    });
                  }}
                />
              </label>
              <select
                aria-label="Apply to"
                value={settings.area}
                onChange={(e) => {
                  update({ area: e.target.value });
                }}
              >
                {["All", "Upper half", "Lower half", "Rectangle"].map(
                  (area) => (
                    <option key={area}>{area}</option>
                  )
                )}
              </select>
              {settings.area === "Rectangle" &&
                (["left", "top", "width", "height"] as const).map((key) => (
                  <label key={key}>
                    {key} {settings[key]}
                    <input
                      type="range"
                      min={key === "left" || key === "top" ? 0 : 1}
                      max={
                        32 -
                        {
                          left: settings.width,
                          top: settings.height,
                          width: settings.left,
                          height: settings.top,
                        }[key]
                      }
                      value={settings[key]}
                      onChange={(e) => {
                        update({ [key]: Number(e.target.value) });
                      }}
                    />
                  </label>
                ))}
              <button
                type="button"
                aria-pressed={settings.seed === color}
                onClick={() => {
                  update({ seed: settings.seed === color ? "" : color });
                }}
              >
                Material
              </button>
              {settings.seed && (
                <label>
                  Range {settings.distance}
                  <input
                    type="range"
                    max="255"
                    value={settings.distance}
                    onChange={(e) => {
                      update({ distance: Number(e.target.value) });
                    }}
                  />
                </label>
              )}
              {Object.entries(settings.mappings).map(([from, to]) => (
                <button
                  key={from}
                  type="button"
                  aria-label={`Remove mapping ${from}`}
                  onClick={() => {
                    const next = Object.fromEntries(
                      Object.entries(settings.mappings).filter(
                        ([c]) => c !== from
                      )
                    );
                    update({
                      mappings: next,
                      seed: settings.seed === from ? "" : settings.seed,
                    });
                  }}
                >
                  <i style={{ background: from }} />→
                  <i style={{ background: to }} /> ×
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

import { Button } from "@gameartcraft/ui/components/button";
import { Check, Plus } from "lucide-react";
import type { ReactNode } from "react";

export function PaletteBand({
  colors,
  mini = false,
  label,
}: {
  colors: string[];
  mini?: boolean;
  label?: string;
}) {
  // A mini band has room for 8 stripes: sample 16ths, denser at both ends.
  const shown =
    mini && colors.length > 8
      ? [0, 2, 4, 7, 10, 13, 14, 15].map(
          (index) => colors[Math.floor((index * colors.length) / 16)] ?? ""
        )
      : colors;
  return (
    <span
      className={mini ? "ad-mini-palette" : "ad-palette-band"}
      aria-label={label}
      role={label === undefined ? undefined : "img"}
      aria-hidden={label === undefined ? true : undefined}
    >
      {shown.map((color, index) => (
        <span key={`${index}-${color}`} style={{ backgroundColor: color }} />
      ))}
    </span>
  );
}

export function EmptyArtDirection({
  profile = false,
  onCreate,
}: {
  profile?: boolean;
  onCreate: () => void;
}) {
  return (
    <div className="ad-empty-wrap">
      <div className="ad-empty">
        {profile ? (
          <div className="ad-ghost-profile" aria-hidden="true">
            <span />
            <div>
              <i />
              <i />
              <i />
              <i />
            </div>
          </div>
        ) : (
          <div className="ad-ghost-palette" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
        )}
        <div className="ad-empty-copy">
          <h2>{profile ? "No Style Profile" : "No palettes yet"}</h2>
          <p>
            {profile
              ? "Optional. Write your rules, pick a reference and a palette once; Generate can send them with any job. Palettes work without a profile."
              : "Save a named set of colors once, then choose it in Generate, the Image Editor or a Style Profile. An open Asset in Library can start one from its own colors."}
          </p>
        </div>
        <Button onClick={onCreate}>
          <Plus aria-hidden="true" size={14} />
          {profile ? "Create profile" : "New palette"}
        </Button>
      </div>
    </div>
  );
}

export function SaveStatus({
  saved,
  children,
}: {
  saved?: boolean;
  children?: ReactNode;
}) {
  return (
    <output className="ad-save-status">
      {saved === true ? (
        <Check size={16} />
      ) : (
        <span className="ad-unsaved-dot" />
      )}
      {children ?? (saved === true ? "Saved to project" : "Unsaved changes")}
    </output>
  );
}

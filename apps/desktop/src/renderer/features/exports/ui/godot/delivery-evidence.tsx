import { Button } from "@gameartcraft/ui/components/button";
import { useMutation } from "@tanstack/react-query";

import { DashedBox, EvidenceTile, FileText } from "./delivery-parts";

/** Three words in a row, such as "a.tres reads a.png". */
export function LinkedWords({
  words: [from, link, to],
}: {
  words: readonly [string, string, string];
}) {
  return (
    <div className="godot-linked">
      <b title={from}>
        <bdi>{from}</bdi>
      </b>{" "}
      <span>{link}</span>{" "}
      <b title={to}>
        <bdi>{to}</bdi>
      </b>
    </div>
  );
}

export function CopyButton({
  text,
  label,
  small = false,
}: {
  text: string;
  label: string;
  small?: boolean;
}) {
  const copy = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      await navigator.clipboard.writeText(text);
    },
  });
  let shown = label;
  if (copy.isSuccess) {
    shown = "Copied";
  } else if (copy.isError) {
    shown = "Couldn’t copy";
  }
  return (
    <Button
      variant="secondary"
      size={small ? "sm" : "default"}
      aria-live="polite"
      onClick={() => {
        copy.mutate();
      }}
    >
      {shown}
    </Button>
  );
}

/** Choices or files, each with what it means. */
export function MeaningTile({
  title,
  note,
  rows,
}: {
  title: string;
  note?: string;
  rows: readonly (readonly [name: string, text: string])[];
}) {
  return (
    <EvidenceTile title={title} note={note}>
      <dl className="godot-meanings">
        {rows.map(([name, text]) => (
          <div key={name}>
            <dt>
              <FileText text={name} />
            </dt>
            <dd>
              <FileText text={text} />
            </dd>
          </div>
        ))}
      </dl>
    </EvidenceTile>
  );
}

/** What the user can look at in Godot after a delivery. */
export function ToCheckTile({ points }: { points: readonly string[] }) {
  return (
    <EvidenceTile title="Check in Godot" note="we cannot see this">
      <DashedBox>
        <ul className="godot-to-check">
          {points.map((point) => (
            <li key={point}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18" />
              </svg>
              {point}
            </li>
          ))}
        </ul>
      </DashedBox>
      <p>Godot reads the changed files when you switch to its window.</p>
    </EvidenceTile>
  );
}

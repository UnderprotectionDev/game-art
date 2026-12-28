import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useId } from "react";
import type { ReactNode } from "react";

export function ClipInspector({
  title,
  badge,
  children,
  footer,
}: {
  title: string;
  badge?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const id = useId();
  return (
    <section className="clip-card" aria-labelledby={id}>
      <header>
        <h2 id={id}>{title}</h2>
        {badge !== undefined && <span>{badge}</span>}
      </header>
      {children}
      {footer !== undefined && <footer>{footer}</footer>}
    </section>
  );
}

/** One ruled part of the inspector card, with a value beside its heading. */
export function InspectorSection({
  title,
  value,
  tone,
  children,
}: {
  title: string;
  value?: ReactNode;
  tone?: "warning" | "danger";
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section className="clip-card-section" aria-labelledby={id}>
      <div className="clip-card-heading">
        <h3 id={id}>{title}</h3>
        {value !== undefined && <span data-tone={tone}>{value}</span>}
      </div>
      {children}
    </section>
  );
}

export function InspectorRows({
  rows,
}: {
  rows: readonly { label: string; value: string }[];
}) {
  return (
    <dl className="clip-card-rows">
      {rows.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Equal-width choices in a well. */
export function InspectorChoices<T extends string>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T | undefined;
  options: readonly { value: T; label: string; disabledReason?: string }[];
  onPick: (value: T) => void;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      className="clip-choices"
      value={value === undefined ? [] : [value]}
      onValueChange={(next: unknown[]) => {
        const picked = options.find((option) => option.value === next[0]);
        if (picked !== undefined && picked.disabledReason === undefined) {
          onPick(picked.value);
        }
      }}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          aria-disabled={option.disabledReason === undefined ? undefined : true}
          title={option.disabledReason}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

import { Button } from "@gameartcraft/ui/components/button";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import { ToggleGroup } from "@gameartcraft/ui/components/toggle-group";
import { useId } from "react";
import type { ComponentProps, ReactNode } from "react";

export type Tone = "success" | "warning" | "danger" | "data" | "muted";

export function InspectorPanel({
  title,
  badge,
  badgeTone = "muted",
  children,
}: {
  title: string;
  badge?: string;
  badgeTone?: Tone;
  children: ReactNode;
}) {
  return (
    <section className="editor-panel" aria-label={title}>
      <header className="editor-panel-header">
        <h2>{title}</h2>
        {badge !== undefined && (
          <span className="editor-badge" data-tone={badgeTone}>
            {badge}
          </span>
        )}
      </header>
      {children}
    </section>
  );
}

export function InspectorSection({
  label,
  aside,
  asideTone,
  children,
  rule = "top",
}: {
  label?: string;
  aside?: ReactNode;
  asideTone?: Tone;
  children: ReactNode;
  rule?: "top" | "none";
}) {
  return (
    <div className="editor-section" data-rule={rule}>
      {label !== undefined && (
        <div className="editor-section-head">
          <h3>{label}</h3>
          {aside !== undefined && (
            <span className="editor-section-aside" data-tone={asideTone}>
              {aside}
            </span>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

export function Facts({
  rows,
  label,
}: {
  label: string;
  rows: readonly (readonly [string, ReactNode, Tone?])[];
}) {
  return (
    <dl className="editor-facts" aria-label={label}>
      {rows.map(([name, value, tone]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd data-tone={tone}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Notice({
  tone,
  title,
  children,
  role,
  action,
}: {
  tone: Tone;
  title: string;
  children?: ReactNode;
  role?: "alert" | "status";
  action?: ReactNode;
}) {
  return (
    <div className="editor-notice" data-tone={tone} role={role}>
      <strong>{title}</strong>
      {children !== undefined && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Hint({ children, tone }: { children: ReactNode; tone?: Tone }) {
  return (
    <p className="editor-hint" data-tone={tone}>
      {children}
    </p>
  );
}

export function InspectorActions({ children }: { children: ReactNode }) {
  return <div className="editor-actions">{children}</div>;
}

export function ActionButton(props: ComponentProps<typeof Button>) {
  return <Button size="compact" {...props} />;
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T | undefined;
  options: readonly (readonly [T, ReactNode])[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      className="editor-segmented"
      value={value === undefined ? [] : [value]}
      disabled={disabled}
      onValueChange={(next: unknown[]) => {
        const [chosen] = next;
        const match = options.find(([option]) => option === chosen);
        if (match !== undefined) {
          onChange(match[0]);
        }
      }}
    >
      {options.map(([option, name]) => (
        <Toggle key={option} value={option} className="editor-segment">
          {name}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

export function WellField({
  label,
  prefix,
  value,
  onChange,
  invalid,
  disabled,
  wide,
  placeholder,
  inputMode = "decimal",
}: {
  label: string;
  prefix: ReactNode;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  wide?: boolean;
  placeholder?: string;
  inputMode?: "decimal" | "numeric" | "text";
}) {
  const id = useId();
  return (
    <div className="editor-well" data-invalid={invalid} data-wide={wide}>
      <label htmlFor={id}>
        {prefix}
        <span className="sr-only">{label}</span>
      </label>
      <input
        id={id}
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        aria-invalid={invalid}
        disabled={disabled}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </div>
  );
}

import type { ReactNode } from "react";

import { useNineSlice, useSliceState } from "./nine-slice-env";

/** Pixels as whole numbers. The text stays as typed until the field closes,
 * so it can be empty on the way to another number. */
export function PixelField({
  field,
  label,
  value,
  invalid,
  onChange,
  children,
}: {
  /** Tells the fields of one screen apart. */
  field: string;
  label: string;
  value: number;
  invalid?: boolean;
  onChange: (value: number) => void;
  children?: ReactNode;
}) {
  const { store } = useNineSlice();
  const text = useSliceState((state) =>
    state.typing?.field === field ? state.typing.text : `${value}`
  );
  const close = () => {
    if (store.get().typing?.field === field) {
      store.setState((state) => ({ ...state, typing: undefined }));
    }
  };
  return (
    <label className="nine-slice-field" data-invalid={invalid}>
      {children}
      <span className="nine-slice-number">
        <input
          aria-label={label}
          aria-invalid={invalid}
          inputMode="numeric"
          autoComplete="off"
          value={text}
          size={Math.max(1, text.length)}
          onChange={(event) => {
            const typed = event.target.value;
            if (!/^\d*$/u.test(typed)) {
              return;
            }
            store.setState((state) => ({
              ...state,
              typing: { field, text: typed },
            }));
            if (typed !== "") {
              onChange(Number(typed));
            }
          }}
          onBlur={close}
          onKeyDown={(event) => {
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              store.setState((state) => ({ ...state, typing: undefined }));
              onChange(value + (event.key === "ArrowUp" ? 1 : -1));
            } else if (event.key === "Enter") {
              close();
            }
          }}
        />
        <span aria-hidden="true">px</span>
      </span>
    </label>
  );
}

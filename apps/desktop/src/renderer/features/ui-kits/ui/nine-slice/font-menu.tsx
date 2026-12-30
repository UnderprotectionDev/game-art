import { Button } from "@gameartcraft/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@gameartcraft/ui/components/popover";
import { useMutation } from "@tanstack/react-query";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

import { readFontFile } from "../../canvas/title-width";
import { titleFonts, titleSizeLimits } from "../../store/nine-slice-store";
import type { TitleFont } from "../../store/nine-slice-store";
import { useNineSlice, useSliceState } from "./nine-slice-env";
import { PixelField } from "./pixel-field";

/** The game's font for the titles. It only measures and shows them. */
export function FontMenu() {
  const { store } = useNineSlice();
  const font = useSliceState((state) => state.font);
  const size = useSliceState((state) => state.fontSize);
  const own = useSliceState((state) => state.ownFont?.font);
  const read = useMutation({
    networkMode: "always",
    mutationFn: readFontFile,
    onSuccess: (chosen) => {
      const { ownFont } = store.get();
      if (ownFont) {
        document.fonts.delete(ownFont.face);
      }
      store.setState((state) => ({
        ...state,
        ownFont: chosen,
        font: chosen.font,
      }));
    },
  });
  const pick = (next: TitleFont) => {
    store.setState((state) => ({ ...state, font: next }));
  };
  return (
    <Popover>
      <PopoverTrigger className="nine-slice-font">
        <small>Font</small> {font.label}, {size} px
        <ChevronDownIcon aria-hidden="true" size={12} strokeWidth={3} />
      </PopoverTrigger>
      <PopoverContent align="end" className="nine-slice-font-menu">
        <fieldset aria-label="Title font">
          {[...titleFonts, ...(own ? [own] : [])].map((item) => (
            <Button
              key={item.family}
              variant="ghost"
              size="compact"
              aria-pressed={item.family === font.family}
              onClick={() => {
                pick(item);
              }}
            >
              <span className="nine-slice-font-check">
                {item.family === font.family && (
                  <CheckIcon aria-hidden="true" size={14} />
                )}
              </span>
              {item.label}
            </Button>
          ))}
        </fieldset>
        <label className="nine-slice-file">
          <input
            type="file"
            accept=".ttf,.otf,.woff"
            onChange={({ currentTarget: input }) => {
              const file = input.files?.[0];
              if (file) {
                read.mutate(file);
                // The same file can be chosen again after a failure.
                input.value = "";
              }
            }}
          />
          Choose a font file…
        </label>
        <p>
          The file is read only while this screen is open. It is not saved or
          sent.
        </p>
        {read.isError && (
          <p role="alert">
            This font file could not be read. Choose a TTF, OTF or WOFF file.
          </p>
        )}
        <PixelField
          field="font-size"
          label="Font size"
          value={size}
          onChange={(next) => {
            const { min, max } = titleSizeLimits;
            store.setState((state) => ({
              ...state,
              fontSize: Math.min(max, Math.max(min, next)),
            }));
          }}
        >
          Size
        </PixelField>
      </PopoverContent>
    </Popover>
  );
}

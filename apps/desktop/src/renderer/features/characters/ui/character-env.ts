import { characterErrors } from "@gameartcraft/contracts";
import type { CharacterCard } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { KeyboardEvent } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { CharacterModel } from "./character-model";
import type { ClipsCore } from "./clips/clips-data";

export type CharacterQueries = ClipsCore &
  Pick<CoreQueryUtils, "library"> & {
    characters: Pick<
      CoreQueryUtils["characters"],
      "list" | "link" | "unlink" | "previewMatch" | "saveMatch"
    >;
  };

interface CharacterEnv {
  orpc: CharacterQueries;
  projectId: string;
  model: CharacterModel;
}

const Env = createContext<CharacterEnv | null>(null);
export const CharacterProvider = Env.Provider;

export function useCharacter() {
  const env = useContext(Env);
  if (env === null) {
    throw new Error("Character parts must render inside the Character Card");
  }
  return env;
}

export function characterCardsQuery(
  characters: CharacterQueries["characters"],
  projectId: string
) {
  return characters.list.queryOptions({
    input: { projectId },
    networkMode: "always",
    retry: false,
  });
}

export function characterErrorMessage(error: unknown) {
  const known = Object.entries(characterErrors).find(
    ([code]) => error instanceof ORPCError && error.code === code
  );
  return (
    known?.[1].message ?? "Could not change the character card. Try again."
  );
}

/** Both writes return the whole card, so the list shows it at once. */
export function useCharacterLinks() {
  const { orpc, projectId } = useCharacter();
  const queries = useQueryClient();
  const { queryKey } = characterCardsQuery(orpc.characters, projectId);
  const options = {
    networkMode: "always",
    retry: false,
    onSuccess: (card: CharacterCard) => {
      queries.setQueryData(
        queryKey,
        (list) =>
          list && {
            ...list,
            cards: [
              ...list.cards.filter(({ assetId }) => assetId !== card.assetId),
              card,
            ],
          }
      );
    },
    onSettled: () => {
      void queries.invalidateQueries({ queryKey });
    },
  } as const;
  return {
    link: useMutation(orpc.characters.link.mutationOptions(options)),
    unlink: useMutation(orpc.characters.unlink.mutationOptions(options)),
  };
}

/** Up and Down for a toolbar that wraps its buttons into rows. */
export function moveByRow(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
    return;
  }
  event.preventDefault();
  const buttons = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
  ];
  const at = buttons.findIndex((button) =>
    button.contains(document.activeElement)
  );
  const columns = buttons.filter(
    ({ offsetTop }) => offsetTop === buttons[0]?.offsetTop
  ).length;
  buttons[at + (event.key === "ArrowUp" ? -columns : columns)]?.focus();
}

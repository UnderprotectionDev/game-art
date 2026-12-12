import { randomUUID } from "node:crypto";

import { writePngInputSchema } from "@gameartcraft/contracts";
import type {
  ReopenWrittenPngResult,
  WritePngInput,
  WritePngResult,
  WrittenPngInput,
} from "@gameartcraft/contracts";

interface SelectedDestination {
  file: string;
  confirmedVersion: string | null;
}

interface Reservation {
  input: WritePngInput;
  id: string;
  destination?: SelectedDestination;
}

interface WrittenFile {
  input: WrittenPngInput;
  path: string;
  sha256: string;
}

function matchesSelection(expected: WrittenPngInput, actual: WrittenPngInput) {
  return (
    expected.selectionId === actual.selectionId &&
    expected.projectId === actual.projectId &&
    expected.revisionId === actual.revisionId
  );
}

export function createExportSelection(
  hasOpenProject: (projectId: string) => Promise<boolean>
) {
  let reservation: Reservation | undefined;
  const written = new Map<string, WrittenFile>();
  let session = 0;
  const reserve = async (input: WritePngInput) => {
    const selectingSession = session;
    if (
      !(await hasOpenProject(input.projectId)) ||
      selectingSession !== session
    ) {
      return null;
    }
    reservation = { id: randomUUID(), input };
    return reservation.id;
  };
  return {
    clear() {
      reservation = undefined;
      written.clear();
      session += 1;
    },
    // This bridge accepts messages only from Main's private parent port.
    receive(
      message: unknown
    ): Promise<string | null> | boolean | null | undefined {
      if (
        typeof message !== "object" ||
        message === null ||
        !("type" in message)
      ) {
        return undefined;
      }
      if (message.type === "export:reserve") {
        const input = writePngInputSchema.safeParse(
          "input" in message ? message.input : null
        );
        if (!input.success) {
          return null;
        }
        return reserve(input.data);
      }
      if (message.type !== "export:destination") {
        return undefined;
      }
      if (
        reservation === undefined ||
        reservation.destination !== undefined ||
        !("id" in message) ||
        message.id !== reservation.id ||
        !("file" in message) ||
        typeof message.file !== "string" ||
        !("confirmedVersion" in message) ||
        (message.confirmedVersion !== null &&
          typeof message.confirmedVersion !== "string")
      ) {
        return false;
      }
      reservation.destination = {
        file: message.file,
        confirmedVersion: message.confirmedVersion,
      };
      return true;
    },
    async write(
      input: WrittenPngInput,
      run: (
        revision: WritePngInput,
        file: string,
        confirmedVersion: string | null
      ) => Promise<WritePngResult>
    ): Promise<WritePngResult> {
      const current = reservation;
      if (
        current?.destination === undefined ||
        !matchesSelection({ ...current.input, selectionId: current.id }, input)
      ) {
        return { Err: "DESTINATION_REQUIRED" };
      }
      reservation = undefined;
      const writingSession = session;
      const { file, confirmedVersion } = current.destination;
      const result = await run(current.input, file, confirmedVersion);
      if ("Ok" in result && writingSession === session) {
        written.set(input.revisionId, {
          input,
          path: result.Ok.path,
          sha256: result.Ok.revision.sha256,
        });
      }
      return result;
    },
    async reopen(
      input: WrittenPngInput,
      run: (file: string, sha256: string) => Promise<ReopenWrittenPngResult>
    ): Promise<ReopenWrittenPngResult> {
      const file = written.get(input.revisionId);
      if (file === undefined || !matchesSelection(file.input, input)) {
        return { Err: "FILE_REQUIRED" };
      }
      return await run(file.path, file.sha256);
    },
  };
}

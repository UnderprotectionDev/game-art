import { toast } from "@gameartcraft/ui/components/sonner";
import { useEffect, useEffectEvent, useState } from "react";

function carriesFiles(event: DragEvent) {
  return event.dataTransfer?.types.includes("Files") === true;
}

function droppedPng(files: FileList | undefined) {
  if (files?.length !== 1) {
    toast.error("Drop one PNG at a time.");
    return null;
  }
  const [file] = files;
  if (!/\.png$/iu.test(file.name)) {
    toast.error("Only PNG files can be imported.");
    return null;
  }
  return file;
}

/** A PNG dropped anywhere on the window starts the normal import. */
export function PngDrop({
  accepts,
  onDrop,
}: {
  /** False while a dialog or another screen covers the workspace. */
  accepts: () => boolean;
  onDrop: (file: File) => void;
}) {
  const [over, setOver] = useState(false);
  const move = useEffectEvent((event: DragEvent) => {
    if (!carriesFiles(event) || !event.dataTransfer) {
      return;
    }
    event.preventDefault();
    const accepted = accepts();
    event.dataTransfer.dropEffect = accepted ? "copy" : "none";
    setOver(accepted);
  });
  const leave = useEffectEvent((event: DragEvent) => {
    // Moving between elements also fires this, with the next element set.
    if (event.relatedTarget === null) {
      setOver(false);
    }
  });
  const drop = useEffectEvent((event: DragEvent) => {
    if (!carriesFiles(event)) {
      return;
    }
    event.preventDefault();
    setOver(false);
    const file = accepts() ? droppedPng(event.dataTransfer?.files) : null;
    if (file) {
      onDrop(file);
    }
  });
  useEffect(() => {
    const onMove = (event: DragEvent) => {
      move(event);
    };
    const onLeave = (event: DragEvent) => {
      leave(event);
    };
    const onDropped = (event: DragEvent) => {
      drop(event);
    };
    window.addEventListener("dragover", onMove);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDropped);
    return () => {
      window.removeEventListener("dragover", onMove);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDropped);
    };
  }, []);
  return (
    over && (
      <div className="png-drop" aria-hidden="true">
        <strong>Drop to import</strong>
        <span>The PNG is copied into the project. The original stays put.</span>
      </div>
    )
  );
}

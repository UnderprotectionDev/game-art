import type { ClipLoopMeasure, ClipTrack } from "@gameartcraft/contracts";

/** The measured loop point; nothing for a clip that plays once. */
export function measuredLoop({ plays, loop }: ClipTrack) {
  return plays === "loop" ? loop : null;
}

function timesNeighbours({ heldMs, neighbourMs }: ClipLoopMeasure) {
  return `${Math.round((heldMs / neighbourMs) * 10) / 10}×`;
}

const stays = ({ heldFrame, heldMs }: ClipLoopMeasure) =>
  `F${heldFrame} stays ${heldMs} ms`;

/** What the measurement found, in a row's two lines. */
export function measuredText(track: ClipTrack) {
  if (track.plays === "once") {
    return { title: "Plays once", detail: "no loop point to compare" };
  }
  const { loop } = track;
  if (loop === null) {
    return { title: "Nothing to measure", detail: "fewer than 2 frames play" };
  }
  const between = `between F${loop.last} and F${loop.first}`;
  const times = `${timesNeighbours(loop)} its neighbours`;
  if (loop.jump && loop.hold) {
    return {
      title: `Body moves ${loop.shift} px, ${stays(loop)}`,
      detail: `${between} · ${times}`,
    };
  }
  if (loop.jump) {
    return { title: `Body moves ${loop.shift} px`, detail: between };
  }
  if (loop.hold) {
    return { title: stays(loop), detail: times };
  }
  return {
    title: `${loop.shift} px, ${loop.heldMs === loop.neighbourMs ? "even timing" : stays(loop)}`,
    detail: between,
  };
}

/** Why a clip has no loop point to look at. */
export function noLoopText({ plays }: ClipTrack) {
  return plays === "once"
    ? {
        title: "This clip plays once",
        text: "It ends on its last frame, so there is no loop point to compare.",
      }
    : {
        title: "Nothing to compare yet",
        text: "A loop point needs at least two frames that play.",
      };
}

/** The question a marked loop point leaves to the user. */
export function loopQuestion({ jump, hold }: ClipLoopMeasure) {
  if (jump && hold) {
    return "A jump and a pause you want?";
  }
  if (jump) {
    return "A move or a mistake?";
  }
  return hold ? "A pause or a stutter?" : "Nothing stands out";
}

function timingText(loop: ClipLoopMeasure) {
  if (loop.hold) {
    return `F${loop.heldFrame} lasts ${timesNeighbours(loop)} its neighbours.`;
  }
  return loop.heldMs === loop.neighbourMs
    ? "Timing is even."
    : `F${loop.heldFrame} lasts ${loop.heldMs} ms.`;
}

/** The two compared loop points in words. */
export function outlineText(loop: ClipLoopMeasure) {
  const timing = timingText(loop);
  if (loop.jump) {
    return {
      title: loop.hold
        ? "The body changes place, then waits"
        : "The body changes place",
      text: `The two outlines sit apart. ${timing}`,
    };
  }
  const body =
    loop.shift < 2
      ? "The body stays put."
      : `The body moves ${loop.shift} px, as it does between other frames.`;
  return {
    title: loop.hold ? "The pose waits" : "Nothing stands out",
    text: `${body} ${timing}`,
  };
}

const marked = ({ jump, hold }: ClipLoopMeasure) => jump || hold;

export function pairText(
  names: readonly [string, string],
  loops: readonly [ClipLoopMeasure, ClipLoopMeasure]
) {
  const [a, b] = loops;
  const decide =
    "It can’t tell a mistake from a pause you wanted. Play both and decide.";
  if (marked(a) && marked(b)) {
    const same = a.jump === b.jump && a.hold === b.hold;
    return {
      title: same
        ? "Both are marked, for the same reason"
        : "Both are marked, for different reasons",
      text: `The check sees that something changes at the loop point. ${decide}`,
    };
  }
  if (marked(a) || marked(b)) {
    return {
      title: `Only ${marked(a) ? names[0] : names[1]} is marked`,
      text: `The check sees that something changes at its loop point. ${decide}`,
    };
  }
  return {
    title: "Neither is marked",
    text: "The check sees no jump and no long frame at either loop point. Play both and decide.",
  };
}

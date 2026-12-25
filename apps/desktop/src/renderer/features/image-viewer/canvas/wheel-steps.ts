/** A mouse wheel notch moves one zoom step. Trackpads send many small deltas
 * for one gesture, so they add up to a notch before the zoom moves. */
const notch = 40;
const pinchNotch = 8;

export function createWheelSteps() {
  let travelled = 0;
  let last = 0;
  return (event: Pick<WheelEvent, "deltaY" | "ctrlKey" | "timeStamp">) => {
    if (
      event.timeStamp - last > 200 ||
      Math.sign(event.deltaY) !== Math.sign(travelled)
    ) {
      travelled = 0;
    }
    last = event.timeStamp;
    travelled += event.deltaY;
    if (Math.abs(travelled) < (event.ctrlKey ? pinchNotch : notch)) {
      return 0;
    }
    const direction = travelled > 0 ? -1 : 1;
    travelled = 0;
    return direction;
  };
}

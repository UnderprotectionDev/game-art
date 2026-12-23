import { Ending } from "./ending";
import { Overlay } from "./overlay";
import { Batch } from "./panels/batch";
import { Change } from "./panels/change";
import { Colours } from "./panels/colours";
import { Effects } from "./panels/effects";
import { Export } from "./panels/export";
import { Familiar } from "./panels/familiar";
import { Flight } from "./panels/flight";
import { Grid } from "./panels/grid";
import { Hud } from "./panels/hud";
import { Jobs } from "./panels/jobs";
import { Library } from "./panels/library";
import { Plan } from "./panels/plan";
import { Tiles } from "./panels/tiles";
import { Turns } from "./panels/turns";

/** Everything past the opening screen: one panel a stop, the HUD, the end. */
export const rest = {
  plan: Plan,
  colours: Colours,
  jobs: Jobs,
  turns: Turns,
  hud: Hud,
  effects: Effects,
  familiar: Familiar,
  grid: Grid,
  change: Change,
  flight: Flight,
  tiles: Tiles,
  library: Library,
  batch: Batch,
  export: Export,
  overlay: Overlay,
  ending: Ending,
};

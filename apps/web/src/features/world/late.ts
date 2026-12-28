import { Archive } from "./archive";
import { spotAt } from "./archive-state";
import { Chosen } from "./chosen";
import { figureAt, isCourt, ringOf } from "./court-state";
import { drawGlow, Dresser } from "./dresser";
import { Foundry } from "./foundry";
import { GROUND } from "./foundry-art";
import { Harbour } from "./harbour";
import type { Picture } from "./images";
import { InkWave } from "./ink-wave";
import { brush, Lake, land as painted } from "./land";
import { Oasis, owlSpot } from "./oasis";
import { OwlFlight, placeOwl, skyPlace } from "./owl-flight";
import { Owlery } from "./owlery";
import { propColours } from "./palettes";
import { Mirror } from "./ridge";
import type { Point, WorldData } from "./route";
import {
  drawGroundSeason,
  drawSeason,
  drawWindows,
  windowsOf,
} from "./seasons";
import { SunCourt } from "./sun-court";
import { Village } from "./village";
import { landAt, Voyage } from "./voyage";
import { keepsLight, Works } from "./works";

/**
 * The stops down the road, with what the scene needs to draw them. The first
 * screen shows none of them, so their code loads once the visitor moves.
 */
export const openStops = (data: WorldData, props: Picture, well: Point) => ({
  archive: new Archive(),
  chosen: new Chosen(data.perches),
  court: new SunCourt(),
  dresser: new Dresser(),
  flight: new OwlFlight(),
  foundry: new Foundry(),
  harbour: new Harbour(),
  lake: new Lake(),
  mirror: new Mirror(),
  oasis: new Oasis(),
  owlery: new Owlery(data.perches),
  village: new Village(data, props),
  voyage: new Voyage(),
  wave: new InkWave(well),
  works: new Works(),
  Archive,
  Dresser,
  Foundry,
  GROUND,
  Lake,
  Mirror,
  Owlery,
  Works,
  brush,
  drawGlow,
  drawGroundSeason,
  drawSeason,
  drawWindows,
  figureAt,
  isCourt,
  keepsLight,
  landAt,
  owlSpot,
  painted,
  placeOwl,
  propColours,
  ringOf,
  skyPlace,
  spotAt,
  windowsOf,
});
export type Stops = ReturnType<typeof openStops>;

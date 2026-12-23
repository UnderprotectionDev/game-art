import { MotionStopButton } from "@/features/product/ui/components/motion-stop-button/motion-stop-button";

import { beats, ZONES } from "./beats";
import { here, shown } from "./choices";
import { DownloadButton } from "./download-button";
import { useShared } from "./state";

/** One tab per part of the app; neighbouring stops may share one. */
const names = new Set(beats.map(({ tab }) => tab));
const tabs = [...names].map((tab) => ({
  tab,
  ids: beats.filter((beat) => beat.tab === tab).map(({ id }): string => id),
}));

/** The app's own title bar; its tabs jump along the road. */
export function TitleBar() {
  const current = useShared(here, (state) => state);
  return (
    <header className="title-bar">
      <a className="title-mark" href="/">
        <img alt="" height={28} src="/art/logo.svg" width={28} />
        GameArtCraft
      </a>
      <nav aria-label="Parts of the app" className="well">
        {tabs.map(({ tab, ids }) => (
          <a
            aria-current={ids.includes(current) ? "location" : undefined}
            href={`#${ids[0]}`}
            key={tab}
          >
            {tab}
          </a>
        ))}
      </nav>
      <div>
        <MotionStopButton
          className="title-stop"
          label="Stop motion"
          resumeText="Play motion"
        />
        <div className="title-get">
          <DownloadButton size="compact" />
        </div>
      </div>
    </header>
  );
}

/** Names each map as the wizard crosses into it. */
export function ZoneName() {
  const zone = useShared(shown, (state) => state.zone);
  return (
    <p aria-hidden="true" className="zone-name" key={zone}>
      {ZONES[zone]}
    </p>
  );
}

/** Name and size of the export piece under the pointer. */
export function PieceTag() {
  const piece = useShared(shown, (state) => state.piece);
  if (!piece) {
    return null;
  }
  return (
    <p
      aria-hidden="true"
      className="piece-tag"
      style={{ left: piece.x, top: piece.y }}
    >
      {piece.name}
      <code>
        {piece.w} × {piece.h}
      </code>
    </p>
  );
}

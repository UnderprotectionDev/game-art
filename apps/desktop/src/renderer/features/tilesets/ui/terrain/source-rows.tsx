import type { TerrainOrigin, TerrainSource } from "@gameartcraft/contracts";

import { sourceFacts, sourceSides } from "./source-text";
import type { SourceSide } from "./source-text";
import { textureFile } from "./terrain-models";
import { SourceRow, TerrainSection } from "./terrain-parts";
import type { SourcePictures } from "./use-source-pictures";

/** The two textures of an atlas. A changed one is open from the start. */
export function SourceRows({
  terrain,
  pictures,
  note,
  fixed = false,
}: {
  terrain: TerrainOrigin;
  pictures: SourcePictures;
  /** Next to the file name. */
  note: (source: TerrainSource, side: SourceSide) => string;
  /** Rows that don't open. */
  fixed?: boolean;
}) {
  return (
    <TerrainSection overline="Sources">
      {sourceSides.map((side) => {
        const source = terrain[side];
        return (
          <SourceRow
            key={`${side}-${source.now.state}`}
            name={source.name}
            note={`${textureFile(source.name)} · ${note(source, side)}`}
            path={source.path}
            picture={pictures[side]}
            facts={fixed ? undefined : sourceFacts(source)}
            startsOpen={source.now.state !== "same"}
          />
        );
      })}
    </TerrainSection>
  );
}

# 22 Animation Clip Generation

The [22.01 and 22.02 journey](../journeys/animation-generation.verify.ts) opens the approved knight project in compiled Electron and exercises Generate → Motion. **Choose Reference** selects a saved Revision. **Walk** and **Custom motion** select how to describe the motion. The **Motion description** field is required for a custom clip. **Palette** uses approved Revision colors by default and accepts a saved project Palette. **Generate clip** opens the selected Job for review.

**Clip candidate review** shows the Source sheet with cell boundaries, the approved character, ordered **Inspect pose** buttons, **Play clip / Pause clip**, and **Compare loop transition**. The journey opens both review surfaces, verifies four 64 × 64 source poses and eight playback cells, and plays from the last pose across the loop to the first two. It checks the separate Source records, one fake App-server request per clip and unchanged approved Revision bytes.

**Keyframe for pose** marks the inspected pose. **Description for pose** and **Regenerate pose** submit one new Job in the same review. **Head-core preview** offers **Generated pose** and shows the fit of the full, scaled and partial masks for the fixed-view knight. **Approve character identity** and **Approve motion pose** both gate **Apply replacement**. **Keep current pose** dismisses the replacement. Failed work can use the existing **Retry slot** action. An unconfirmed submission can use **Confirm pose request** with the same request ID.

The journey compares decoded RGBA before and after applying pose 2. It holds a newer replacement and opens the earlier Job via **Review clip candidate**. The earlier Job displays its own candidate with no approval controls. After moving the device journal aside, **Jobs → Saved clips → Review saved clip Walk** reopens the Project's saved review with the same keyframes, applied pixels and playback order. The archived PNGs and review JSON are the Windows evidence.

## Gotchas

- A boundary-clipped or mixed cell and a sheet with multiple empty cells fail extraction. A single empty cell is labeled **Missing** on its **Inspect pose** button. The compiled journey regenerates it in place. The Rust regression compares the three untouched poses.
- Windows proof runs with a compiled fake App-server and keeps pose PNGs and Source records as evidence. The shared harness's hidden-window screenshots time out on this host.

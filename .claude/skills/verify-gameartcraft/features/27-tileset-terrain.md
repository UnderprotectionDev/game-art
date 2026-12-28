# 27 Tilesets

**Tilesets** (⌘3) sits between **Generate** and **Jobs**. The list is on the left, the open tileset beside it.

In the app the area holds an unsent draft for now. Choose **Platform** or **Texture**, describe the materials, pick what you will build and the output rows. **Add thin pieces · 47 tiles** moves the draft to the larger set, and **Example | 23 tiles** switches the pictures on the right. **Terrain** is visible and says it is not available yet. **Generate 4 tilesets** is off and says why. The draft stays while other tabs are open.

The review, progress and approved screens have no data yet. They are shown by the `tilesets` scene of the state workbench.

## Comparing with Paper

After `bun --filter @gameartcraft/desktop build --mode ux-audit`:

```sh
bun .claude/skills/verify-gameartcraft/audits/tilesets-parity/parity.ts --baseline <folder of Paper PNGs> --out /abs/evidence
```

It captures the twelve approved screens in a hidden window, writes `diff/*.png` and `parity.txt`, and reports the title bar, body and status bar apart. The Paper PNGs are named after their screen (`a1EC.png`) and are not kept in the repo. Capture every other state with the state-machine audit and `STATES_SCENES=tilesets`.

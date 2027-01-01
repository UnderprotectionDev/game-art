# 36 Nine-slice

In **Library**, open a kit under **UI kits** and select **Open Nine-slice**. An approved panel or button also has **Nine-slice** in the image editor's tool dock. The page shows the approved PNG with four margin lines beside the same PNG at your game's sizes.

**Panel** shows two titles, "Eşyalar" on a narrow panel and "Görev eşyaları" on a wide one. Type your own titles and widths, or drag the right edge. **Font** offers Open Sans, Mitr, Atkinson Hyperlegible Mono and a font file that is read only while the page is open. A title that is too long shows how many pixels are missing and offers **Widen**.

**Button** shows every approved state at one width. All states share one set of margins.

Margins move by dragging a line, with the arrow keys on a line, or in the **Left**, **Right**, **Top** and **Bottom** fields. **Move all four together** links them. Margins that leave nothing to stretch cannot be saved, and **Go back to** returns to the saved or suggested pair.

After one piece is saved and the other still has no margins, the orange button leads to it, for example **Next: Button margins**. The kit in the Library says **One step left** and offers **Set panel margins** until both are saved.

**Save margins** writes one file per approved Revision in the project's `nine-slice` folder. It never changes the PNG. A new Revision is offered the older margins as a proposal and gets its own file after you save. The page works without a connection.

The [compiled Electron journey](../journeys/nine-slice.verify.ts) approves a Compact kit from fake Codex responses. It compares the four corners of both panel sizes and the three button states with the approved PNG bytes, and measures both titles in the running app. It also covers the title that is too long, margins that clash, the saved files, a restart without a connection and a new Revision. The [Paper design](https://app.paper.design/file/01MABXDH7DPYMYQC3Y50PWMNVV/Pa1) supplies the 1440 × 900 references. [38 Godot UI Theme](38-godot-theme.md) tries saved margins in Godot.

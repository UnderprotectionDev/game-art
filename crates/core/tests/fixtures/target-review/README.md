# Synthetic sword-tip review regression

These two 128×128 RGBA PNGs are deliberately synthetic 32×32 logical sprites, replicated in 4×4 cells. The checkerboard body provides independently observable grid boundaries. The yellow blade runs diagonally through logical cells (19,11)–(25,5). The kept image contains a complete yellow 4×4 cell at (25,5); the lost image has only one yellow Source pixel at (100,20), away from the cell center. Automatic correction should preserve the former tip and lose the latter, at exact Target Size 32×32. They are not actual AI outputs or quality scores.

The four-slot replay also uses [uncertain-draft.png](../real-grid/uncertain-draft.png) (uncertain) and [clean-guided.png](../real-grid/clean-guided.png) (trusted grid). Both the Rust generation integration test and hidden packaged Electron test use these four PNGs; the provider is a local fixture only.

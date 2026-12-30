# Paketli uygulama koşusu (2026-12-30)

macOS arm64, `bun run package:smoke` ile paketlenen uygulama, sahte Codex, Godot 4.8.

```sh
GAC_VERIFY_PACKAGED=1 GAC_VERIFY_GODOT=/Volumes/SSD/Godot.app/Contents/MacOS/Godot \
  bunx playwright test -c .claude/skills/verify-gameartcraft/playwright.config.ts \
  journeys/direction-clips.verify.ts journeys/direction-delivery.verify.ts journeys/direction-colors.verify.ts
```

| Yolculuk | Sonuç |
| --- | --- |
| direction-clips: yalnız yanlış eldeki kuzeybatı yeniden istenir ve onaylanır | geçti (16.6s) |
| direction-colors: turkuaz yürüyüş onaylı maviyi alır | geçti (15.1s) |
| direction-delivery: yandan gelen yön yeniden üretilir, sekizi Godot'a gider | geçti (31.4s) |

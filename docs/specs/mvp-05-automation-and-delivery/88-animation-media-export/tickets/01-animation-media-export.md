# 01 — Animation Media Export

**What to build:** Kullanıcı animasyonu GIF, WebP veya video olarak dışa aktarır ve döngüyü teslim dosyasında oynatır.

**Blocked by:**

- [23.04 Align Pivots and Feet](../../../mvp-02-godot-game-assets/23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.
- [48.01 Video to Sprite Sheet Conversion](../../../mvp-03-art-production-and-editing/48-video-to-sheet/tickets/01-video-to-sprite-sheet-conversion.md) — gerçek medyada doğrulanmış FFmpeg ve ffprobe süreçleri.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

- [ ] Onaylı örnek Animation Clip GIF, WebP ve video olarak alınır.
- [ ] Teslim edilen dosyayla döngü ve görünür kare sırası karşılaştırılır.

- [ ] Rust çekirdeği, yönetilen FFmpeg ve ffprobe süreçleriyle görünür kareleri ve süreleri medya dosyasına taşır.
- [ ] Basış karesi komşusunun iki katı süreyle görünür. FFprobe ile toplam süre kontrol edilir. Video oynatıcıda tekrar açıkken son kareden ilk kareye geçiş önizlemeyle karşılaştırılır.

[Phase Specification](../spec.md)

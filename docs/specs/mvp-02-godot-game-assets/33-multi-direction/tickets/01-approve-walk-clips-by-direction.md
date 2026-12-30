# 01 — Approve Walk Clips by Direction

**What to build:** Aynı kamera açısından sekiz klip değerlendirilir; yanlış yandan gelen kuzeybatı adayı reddedildiğinde yalnız o yön için yeniden üretim istenir.

**Blocked by:**

- [31.01 Character Card](../../31-character-card/tickets/01-character-card.md) — aynı karakterin sekiz yönünü birlikte incelemek için kullanılan kart.
- [32.01 Four- and Eight-Direction Character Views](../../32-direction-views/tickets/01-four-and-eight-direction-character-views.md) — kamera açısı ile yönü ayrılmış karakter görünümleri.
- [23.04 Align Pivots and Feet](../../23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.

**Status:** implemented — verified locally on compiled and packaged macOS Electron with fake Codex and Godot 4.8 (30 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [x] Reddedilen tek yön yeniden üretilirken diğer onaylı yönler korunur.
- [x] Karakter kartında aynı kamera açısından sekiz yön birlikte incelenir; yandan görünen kuzeybatı yürüyüşü reddedilip yalnız o yön yeniden istenir.
- [x] Manuel kanıt: Kuzeybatı yürüyüşü yenilenirken kamera açısı ve kılıcın tutulduğu el ayrıca incelenir.
- [x] Sekiz yönlü örnekte reddedilen yönün dışında diğer onaylı kareler birebir korunur.
- [x] Aynı onaylı malzeme seçimi ve yerel seed ile yönler/kareler arasında tutarlı palet eşleme yapılabilir; kaynak alfa, maske dışı pikseller ve geometri korunur. Bu AI seed değildir.

## Doğrulama

Derlenmiş ve paketlenmiş uygulamada [teslim yolculuğu](../../../../../.claude/skills/verify-gameartcraft/journeys/direction-delivery.verify.ts) sahte Codex ile çalıştı. Kuzeybatı yürüyüşü ilk seferde yandan görünerek geldi, "Wrong direction" nedeni ve notla reddedildi. Yalnız kuzeybatı aynı neden ve notla yeniden istendi, doğru gelince onaylandı. [Yön klipleri yolculuğu](../../../../../.claude/skills/verify-gameartcraft/journeys/direction-clips.verify.ts) yanlış eldeki kılıçla çizilmiş kuzeybatı için aynı yolu izledi: 18. istek yalnız kuzeybatıyı istedi, onaylı kliplerin baytları değişmedi, düzeltilmiş yön onaylandı. [Paketli uygulama koşusu](../evidence/33-packaged-run.md) kayıtlıdır.

Kamera açısı ve kılıç eli düzeltilmiş klibin görüntüsünde ayrıca gözle incelendi: karakter arkadan ve sola dönük, açı komşu yönlerle aynı, kılıç sağ elde.

[Renk eşleme yolculuğu](../../../../../.claude/skills/verify-gameartcraft/journeys/direction-colors.verify.ts) turkuaz pelerini yedi onaylı yürüyüşün mavisine çevirdi ve sonucu yeni aday olarak kaydetti. [Rust testleri](../../../../../crates/core/tests/character_clips/clip_match.rs) aynı seed ile aynı sonucu, alfayı, eşlenen renkler dışındaki pikselleri ve geometriyi sınar. Onaylanmış bir eşlemenin renkleri aynı hareketin diğer yönlerine aynen uygulanır; o yönde renklerin miktarı farklı olsa da sonuç değişmez.

Sahte Codex, Paper’daki şövalye çizimlerini geri verir. Gerçek Codex ile istek yapılmadı.

[Yandan gelen kuzeybatı](../evidence/33-01-wrong-side-review.png) · [Reddedilen yön](../evidence/33-01-matrix-rejected.png) · [Düzeltilmiş kuzeybatı](../evidence/33-01-corrected-review.png) · [Renk eşleme](../evidence/33-01-colour-match.png) · [Yanlış el reddedildi](../evidence/33-01-wrong-hand-rejected.png) · [Yanlış el düzeltildi](../evidence/33-01-wrong-hand-approved.png)

[Phase Specification](../spec.md)

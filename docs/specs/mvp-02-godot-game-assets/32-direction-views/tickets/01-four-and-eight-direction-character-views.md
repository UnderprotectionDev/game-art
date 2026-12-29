# 01 — Four- and Eight-Direction Character Views

**What to build:** Karakterin dört veya sekiz yönü üretilir; kamera açısı ile bakış yönü ayrı izlenir ve kullanıcı yalnız reddettiği yönü yeniler.

**Blocked by:**

- [13.01 Approve a New Asset](../../../mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md) — önceki teslim diliminin kabul kaydı.

**Status:** implemented — verified locally on compiled macOS Electron with fake Codex (29 Dec 2026)

**Teknik referans** [06.03 Generate a Candidate from a Reference](../../../mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — görsel referansla yeni aday üretimi.

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [x] Onaylı karakterden dört ve sekiz yön görünümü hazırlanır.
- [x] Kamera açısı ile bakış yönü ayrı tutulur, reddedilen yön yenilenirken diğer onaylar korunur.
- [x] Sekiz yönün görsel yön ve ekipman doğruluğunu ayrı onayla; palet, hedef ölçü ve baseline’ı yerelde denetle.

## Doğrulama

Derlenmiş uygulamada [yön yolculuğu](../../../../../.claude/skills/verify-gameartcraft/journeys/direction-views.verify.ts) sahte Codex ile çalıştı. Onaylı şövalyeden önce dört ana yön, sonra dört ara yön istendi. Kuzeybatı "Sword in wrong hand" nedeniyle reddedildi ve yalnız o yön yeniden çizildi. Dokuz istek sekiz onaylı görünüm verdi. Karakterin ve onaylı yedi görünümün baytları değişmedi. Dokuz görselin hepsi 64×64, ayakları 61. satırda. Proje çevrimdışı yeniden açılınca sekiz yön de göründü.

[Rust testleri](../../../../../crates/core/tests/characters.rs) istek sayısını, kamera açısı ile yönün ayrı tutulmasını, paleti, hedef ölçüyü, ayak satırını, çakışan istek ve onayları ve AI ile yeniden çizilen görünümün onaylının yerine geçmediğini sınar. Sözleşme örnekleri TS ve Rust tarafında aynıdır. Arayüz testleri dört soruyu, klavyeyi, red nedenini ve hata durumlarını sınar.

Sahte Codex, Paper’daki şövalye çizimlerini geri verir. Gerçek Codex ile istek yapılmadı. Yönün ve ekipmanın doğru çizilip çizilmediğine kullanıcı her görünümde karar verir.

[Dört yön](../evidence/32-01-four-views.png) · [İnceleme](../evidence/32-01-review.png) · [Reddedilen kuzeybatı](../evidence/32-01-north-west-rejected.png) · [Sekiz yön](../evidence/32-01-eight-views.png)

[Phase Specification](../spec.md)

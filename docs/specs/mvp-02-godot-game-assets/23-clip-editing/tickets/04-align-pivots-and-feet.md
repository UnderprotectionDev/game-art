# 04 — Align Pivots and Feet

**What to build:** Frame pivot ve hizalama ayarlarıyla ayak hattı ve konum tutarlı hâle getirilir; komşu kareler birlikte incelenir.

**Blocked by:**

- [23.03 Play and Compare Loops](03-play-and-compare-loops.md) — döngülü klip oynatma ve karşılaştırma.

**Status:** implemented — verified locally on compiled Windows Electron (27 Dec 2026)

**Teknik referans** [13.02 Approve a Correction as a Revision](../../../mvp-01-single-image-production/13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) — aynı Asset’e ait değişmez revizyonlar.

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

- [x] Pivot ile ayak çizgisi bütün karelerde sabitlenir.
- [x] Klipte bir kare gizlenir, basış süresi iki kat yapılır, kare sırası ve pivot değiştirilir; döngüde görülen ayak çizgisi ve süreler beklenen görünümü verir. Döngü uyarısı kasıtlı bekleme ile gerçek sıçrama örneklerinde sınanır.
- [x] Kullanıcı düzenlenmiş klibi onaylar. Görünür kareler, sıra, süre ve pivotlar onaylı Revision ile yeniden açılır. Sonraki düzenlemeler yeniden onaya kadar bu Revision’ı korur.
- [x] 64px yürüyüş/zıplamada yere basan karelerin ortak baseline’ını, havadaki root offset’ini ve clipping olmamasını karşılaştır.

## Yerel doğrulama

- Birleşik yolculukta bir kare gizlendi, basış süresi iki katına çıktı, sıra ve pivot değişti. Oynayan yedi karenin hepsinde ayak altı 58. satırda kaldı. [Masaüstü yolculuğu](../../../../../.claude/skills/verify-gameartcraft/features/23-clip-editing.md)
- 64 px zıplamada F1–F4 ayak satırları 58, 54, 58 ve 58 oldu. Yere basan kareler ortak çizgide, F2 seçilen 4 px yüksekliktedir. F2 20 px'e çıkınca canvas 64×77 oldu ve 1231 opak pikselin tamamı çizildi.
- R1 ve R2 dosyalarının SHA-256 değerleri sonraki düzenleme, yeni Revision ve ayrı Asset onayından sonra aynı kaldı.
- Yeniden açılış ve değişmezlik Rust'ta `approved_revisions_reopen_and_keep_their_bytes`, ortak çizgi ve kesilmeme `walk_and_jump_share_a_ground_line_without_clipping` ile doğrulandı. [Rust testleri](../../../../../crates/core/tests/clip_editing.rs)

Paketli macOS Electron kabulü açık. Kullanıcı bu denemeyi 27.12.2026 tarihinde sonraya bıraktı.

[Phase Specification](../spec.md)

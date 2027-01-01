# 01 — Generate Motion from a Preset or Description

**What to build:** Kullanıcı yürüyüş presetini seçebilir veya özel hareketi metinle anlatabilir; oluşan karelerin düzeni ve hareket tutarlılığı değerlendirilebilir.

**Blocked by:**

- [13.01 Approve a New Asset](../../../mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [22.03 Decide the Frame Generation Strategy](03-decide-the-frame-generation-strategy.md) — seçilen kare üretim stratejisi.

**Status:** implemented — verified locally on compiled Windows Electron (26 Dec 2026)

**Teknik referans** [06.03 Generate a Candidate from a Reference](../../../mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — görsel referansla yeni aday üretimi.

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

**Scope condition:** [22.03 kararı](03-decide-the-frame-generation-strategy.md) kare kare üretimi seçerse her kare ayrı aday olarak gelir; tek sheet üretimini seçerse sheet yerel olarak karelere bölünür. Tek kare yenileme (22.02) seçilen yola göre uygulanır.

- [x] Hareket presetinden ya da serbest tariften karakter klibi üretilir.
- [x] Hazır “yürüme” hareketi seçilerek onaylı şövalyeden klip adayı üretilir.
- [x] Hareket metinle tarif edilerek ayrı bir klip adayı üretilir.

## Yerel doğrulama

- Gizli derlenmiş Windows Electron üzerinden Walk ve kalkanı kaldırma tarifi ayrı Job olarak gönderildi. Codex CLI 0.180.0 her Job'u bir Attempt ile tamamladı. İki ayrı 1254 × 1254 Source, dört 64 × 64 poz ve sekiz oynatma hücresi olarak açıldı. Gönderilen Revision hash'i iki kayıtta da onaylı şövalyeyle eşleşti. Sağlayıcı gözlenen referans bildirimi göndermedi.
- Walk önizlemesinde dört pozun ground satırı 47. Özel harekette ground satırları 52, 52, 45, 45 olarak görüldü. Özel harekette kullanıcı tarifinden bağımsız otomatik ayak hizası uygulanmadı. Kullanıcı hareketi ve kimliği ayrı inceleyebilir.
- Rust entegrasyonu aynı isteğin tekrar gönderilmemesini, paleti, hücre sınırı ihlalinin reddini ve proje yeniden açıldığında aynı pozun üretilmesini sınar. [Gizli masaüstü yolculuğu](../../../../../.claude/skills/verify-gameartcraft/features/22-animation-generation.md) sahte App-server ile iki akışı, klavyeyle poz incelemeyi, döngü geçişini ve diskteki kayıtları doğrular.
- macOS paketli Electron kabulü bu Windows koşusunda açık kaldı.

**Güncel durum (1 Ocak 2027):** Klip boyutu karakteri izler. 32 ve 128 px Rust testinde sınandı, gerçek Codex ile denenmedi. [Ürün kararı](../../../../prd/decisions.md).

[Phase Specification](../spec.md)

# 02 — Flag Atlases with Changed Sources

**What to build:** Çim PNG'si aynı dosya yolunda değiştiğinde katalog yalnız etkilenmiş atlası eski gösterir; kullanıcı yeniden hazırlayıp dikiş kontrolünü başlatır.

**Blocked by:**

- [28.01 Build Connected Terrain Transitions](01-build-connected-terrain-transitions.md) — taban tile’a bağlı geçiş atlasları.
- [27.02 Preview Tile Seams](../../27-tileset-terrain/tickets/02-preview-tile-seams.md) — döşenmiş dikiş önizlemesi.

**Status:** implemented — verified locally on compiled Windows Electron (28 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

- [x] Aynı yolda değişen tile'dan sonra yalnız bağlı atlas eski görünür ve yeniden hazırlamayı kullanıcı başlatır.
- [x] Çim–toprak ve taş–kar atlasları hazırlanır; aynı yoldaki çim değiştirilip proje açıldığında yalnız çim–toprak eski görünür. Kullanıcı güncel atlası üretip dikişi önizler.
- [x] Manuel kanıt: Yeniden hazırlanan platformer geçişinin görsel uyumu ayrıca incelenir ve kaydedilir.

## Doğrulama

Aynı [arazi yolculuğunda](../../../../../.claude/skills/verify-gameartcraft/journeys/terrain.verify.ts) onaylı çim PNG'si uygulama kapalıyken değiştirildi. Proje açılınca yalnız çim–toprak eski göründü ve hiçbir şey kendiliğinden hazırlanmadı. Atlas **Rebuild atlas** ile yeniden hazırlandı, eskisiyle yan yana incelendi ve yeni Revision olarak onaylandı. Eski atlasın baytları değişmedi. [Rust testleri](../../../../../crates/core/tests/terrain.rs) yeni Revision'ı, kullanılamayan kaynağı ve okunamayan kaydı da sınar. Dolu disk yalnız benzetimle sınandı.

[Görsel uyum kaydı](../evidence/28-02-acceptance.md)

[Phase Specification](../spec.md)

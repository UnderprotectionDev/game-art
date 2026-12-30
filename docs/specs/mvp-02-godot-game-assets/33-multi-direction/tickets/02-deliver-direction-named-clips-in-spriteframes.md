# 02 — Deliver Direction-Named Clips in SpriteFrames

**What to build:** Teslim edilen SpriteFrames tek dosyada yön adlarını taşır; kullanıcı bir yönü tekrar teslim ettiğinde diğer yedi klibin kayıtları ve görselleri değişmez.

**Blocked by:**

- [33.01 Approve Walk Clips by Direction](01-approve-walk-clips-by-direction.md) — yön bazında onaylı klipler.
- [26.01 Godot 4 Animation Delivery](../../26-godot-clip/tickets/01-godot-4-animation-delivery.md) — Godot’ta oynatılabilen atlas ve SpriteFrames.
- [25.02 Redeliver to the Same Path](../../25-godot-delivery/tickets/02-redeliver-to-the-same-path.md) — kararlı yola yeniden teslim ve korunmuş sahne bağlantıları.

**Status:** implemented — verified locally on compiled and packaged macOS Electron with fake Codex and Godot 4.8 (30 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [x] Sekiz yön tek SpriteFrames'te `walk_n` … `walk_nw` adlarıyla gelir; yeniden teslim yalnız değişen yönü günceller.
- [x] Kuzeybatı yürüyüşü yanlış kamera açısıyla geldiğinde yalnız o yön yenilenir. Godot'da aynı SpriteFrames içinde sekiz yön adı korunur; yeniden teslim yalnız walk_nw klibini değiştirir.
- [x] Gerçek SpriteFrames kaydet/yeniden aç ve 8/8 yön oynatma, atlas hücresi ve süreyi sınar.
- [x] İkinci klip olarak 64×64 sekiz yönlü zıplama/benzer hava hareketi ile ayrı root offset, 5 oynatma hücresi ve kaynak 3 yeni keypose + tekrar neutral örneği sınanır; bu sayı genel klip sınırı değildir.

## Doğrulama

[Teslim yolculuğu](../../../../../.claude/skills/verify-gameartcraft/journeys/direction-delivery.verify.ts) derlenmiş ve paketlenmiş uygulamada gerçek bir Godot 4.8 projesine yazdı. Sekiz yürüyüş `knight_walk.tres` ve sekiz PNG olarak geldi. Kuzeybatı yenilenip yeniden teslim edildiğinde yalnız `walk_nw.png` ve `knight_walk.tres` dosyalarının baytları ve değişme zamanı değişti. Diğer yedi yönün animasyon kaydı, süreleri ve Godot’un çizdiği pikseller aynı kaldı.

64×64 zıplama her yönde ayrı root offset, 5 oynatma hücresi, 3 yeni poz ve tekrarlanan ilk kareyle teslim edildi. Godot sekiz yönü oynattı ve dosyayı kaydedip yeniden açınca sonuç değişmedi.

[Rust testleri](../../../../../crates/core/tests/godot_clip_set.rs) yarıda kalan teslimi, geri dönüşü, dışarıdan düzenlenen süreyi ve hücreyi, silinen yönü ve eksik resmi sınar. Durdurma, bitirme ve geri dönüş yön seti için derlenmiş uygulamada değil, Rust ve arayüz testlerinde denendi.

Kullanıcının `.tres` dosyasına eklediği fazladan bir animasyon tek yön teslimini durdurur; dosya değişmez.

[İlk teslim](../evidence/33-02-first-delivery.png) · [Yalnız kuzeybatı](../evidence/33-02-redelivery.png) · [Teslim kaydı](../evidence/33-02-redelivery-receipt.png) · [Godot’ta yürüyüşler](../evidence/33-02-godot-walks.png) · [Zıplama](../evidence/33-02-jump-receipt.png) · [Godot’ta zıplamalar](../evidence/33-02-godot-jumps.png) · [Paketli uygulama koşusu](../evidence/33-packaged-run.md)

[Phase Specification](../spec.md)

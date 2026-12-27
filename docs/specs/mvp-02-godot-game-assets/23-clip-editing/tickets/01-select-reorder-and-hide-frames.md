# 01 — Select, Reorder, and Hide Frames

**What to build:** Kullanıcı klipte bir kareyi siler, yerini değiştirir veya gizler; gizli kare oynatma ve teslimde kullanılmaz.

**Blocked by:**

- [22.01 Generate Motion from a Preset or Description](../../22-animation-generation/tickets/01-generate-motion-from-a-preset-or-description.md) — karakterden üretilen hareket kareleri ve klip adayı.

**Status:** implemented — verified locally on compiled Windows Electron (27 Dec 2026)

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

- [x] Kareler silinir, sıralanır ve bozuk kare gizlenir.
- [x] Bir kare gizlendiğinde görünür kare listesinde yalnız kalan kareler seçilen sırada yer alır.

## Yerel doğrulama

- Gizli derlenmiş Windows Electron yolculuğu sekiz karelik yürüyüşte F5'i gizledi, F7'yi klavyeyle, F8'i sürükleyerek taşıdı. F3'ü sildi, silmeyi geri aldı ve ilk pozu F9 olarak sona ekledi. Uygulama yeniden açıldığında **F1 F2 F8 F3 F4 (F5) F7 F6 F9** sırası ve geri alma adımları korundu. [Masaüstü yolculuğu](../../../../../.claude/skills/verify-gameartcraft/features/23-clip-editing.md)
- Gizleme, silme ve taşımanın yalnız kalan kareleri seçilen sırada bıraktığı Rust'ta `hiding_deleting_and_moving_leave_the_chosen_visible_frames` ile doğrulandı. [Rust testleri](../../../../../crates/core/tests/clip_editing.rs)
- Gizli kare oynatmada atlanır ve onaylı klipte işaretli kalır. Sprite Sheet teslimi 24 kapsamındadır.

Paketli macOS Electron kabulü açık. Kullanıcı bu denemeyi 27.12.2026 tarihinde sonraya bıraktı.

[Phase Specification](../spec.md)

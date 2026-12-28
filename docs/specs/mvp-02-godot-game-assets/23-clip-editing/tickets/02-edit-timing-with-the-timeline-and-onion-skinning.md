# 02 — Edit Timing with the Timeline and Onion Skinning

**What to build:** Komşu kareler üst üste incelenir ve Frame süreleri ayrıdır; yere basış örneğinde bir kare komşusunun iki katı süre alır.

**Blocked by:**

- [23.01 Select, Reorder, and Hide Frames](01-select-reorder-and-hide-frames.md) — seçilmiş görünür karelerin sırası.

**Status:** implemented — verified locally on compiled Windows Electron (27 Dec 2026)

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

- [x] Kare süreleri ayarlanır ve komşu kareler onion skin ile görünür.
- [x] Ayağın yere bastığı kare komşu karenin iki katı süreyle gösterilir ve süre döngüde böyle oynar.

## Yerel doğrulama

- Birleşik yolculuk sahnedeki kare değişimlerini ölçtü. Süresi iki katına çıkan F1 döngüde 166,7 ms, komşuları 82,7–83,6 ms kaldı. Ölçüm bir ekran karesi kadar yuvarlanır. [Masaüstü yolculuğu](../../../../../.claude/skills/verify-gameartcraft/features/23-clip-editing.md)
- Önceki ve sonraki görünür kare **Onion skin** ile birlikte çizilir. Gizli kare komşu sayılmaz. 0 ms reddedilir ve onayı kapatır.
- Süre kuralı Rust'ta `a_contact_frame_can_play_twice_as_long_as_its_neighbour` ile doğrulandı. [Rust testleri](../../../../../crates/core/tests/clip_editing.rs)

Paketli macOS Electron kabulü açık. Kullanıcı bu denemeyi 27.12.2026 tarihinde sonraya bıraktı.

[Phase Specification](../spec.md)

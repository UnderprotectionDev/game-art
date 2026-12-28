# 03 — Play and Compare Loops

**What to build:** Oynatma sırasında son kare ile ilk kare karşılaştırılır; yerel ölçüm olası sıçramayı işaretler ancak kasıtlı beklemeyi kabul edip etmeme kullanıcı kararıdır.

**Blocked by:**

- [23.02 Edit Timing with the Timeline and Onion Skinning](02-edit-timing-with-the-timeline-and-onion-skinning.md) — kare süreleri ve timeline.

**Status:** implemented. Local Windows verification complete. The user left the choice between three walks to the agent, which chose the even walk.

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

- [x] Döngü gizlenen kareyi atlar ve kalan kareleri seçilen sırada oynatır.
- [x] Olası takılmalar işaretlenir; son–ilk kare geçişi karşılaştırılıp son seçimi kullanıcı yapar.
- [x] Manuel kanıt: Görünür sıçrama içeren ve kasıtlı bekleme içeren iki klipte döngü uyarıları karşılaştırılır; yanlış uyarılar kaydedilir.
- [x] Üç yürüyüş adayındaki uyarıları ve döngüleri karşılaştıran kullanıcı oyuna alacağı adayı seçer.

## Yerel doğrulama

- Döngü gizli kareyi atladı ve kareleri seçilen sırada oynattı. Yolculuk sırayı sahneden okudu. [Masaüstü yolculuğu](../../../../../.claude/skills/verify-gameartcraft/features/23-clip-editing.md)
- Karşılaştırmayı bir ajan, derlenmiş uygulamanın ekran görüntülerinden ve ölçülen sürelerden yaptı:

| Klip | Uygulamanın işareti | Değerlendirme |
| --- | --- | --- |
| Düzgün yürüyüş | İşaret yok | Doğru |
| Her pozda 2 px kayan, sonda 6 px geri dönen yürüyüş | **Body moves 6 px** | Doğru |
| İçinde 5 px yükselen, döngüde 6 px yana sıçrayan yürüyüş | **A move or a mistake?** | Doğru |
| F8'i bilerek 240 ms bekleyen yürüyüş | **F8 stays 240 ms** | Kusur sayılırsa yanlış uyarı |
| Basış karesi 160 ms süren yürüyüş | **F1 stays 160 ms** | Yanlış uyarı |
| Yalnız son pozu 6 px kayık yürüyüş | **Body moves 6 px** | Doğru. İlk sürüm bu sıçramayı kaçırıyordu |

- Ölçüm onayı engellemez ve aday sıralamaz. Kullanıcı notunu **Intended** veya **Stutter** olarak bırakır.
- Görüntüler: [sıçrama ve bekleme](../evidence/23-03-jump-and-hold.png) · [üç yürüyüş](../evidence/23-03-three-walks.png). `C-A352` sıçrayan, `C-F5C4` bekleyen, `C-D520` düzgün yürüyüştür.
- Oyuna girecek yürüyüş `C-D520`. Kullanıcı 27.12.2026 tarihinde açık kararları ajana bıraktı, seçimi ajan yaptı. Bu yürüyüşte işaret yok. `C-A352` döngüde sıçrıyor, `C-F5C4` son karede bekliyor. Kullanıcı üç klibi kendisi karşılaştırmadı ve seçimi **Compare loops** ekranında değiştirebilir.

Paketli macOS Electron kabulü açık. Kullanıcı bu denemeyi 27.12.2026 tarihinde sonraya bıraktı.

[Phase Specification](../spec.md)

# 04 — Align Pivots and Feet

**What to build:** Frame pivot ve hizalama ayarlarıyla ayak hattı ve konum tutarlı hâle getirilir; komşu kareler birlikte incelenir.

**Blocked by:**

- [23.03 Play and Compare Loops](03-play-and-compare-loops.md) — döngülü klip oynatma ve karşılaştırma.

**Status:** ready-for-agent

**Teknik referans** [13.02 Approve a Correction as a Revision](../../../mvp-01-single-image-production/13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) — aynı Asset’e ait değişmez revizyonlar.

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

- [ ] Pivot ile ayak çizgisi bütün karelerde sabitlenir.
- [ ] Klipte bir kare gizlenir, basış süresi iki kat yapılır, kare sırası ve pivot değiştirilir; döngüde görülen ayak çizgisi ve süreler beklenen görünümü verir. Döngü uyarısı kasıtlı bekleme ile gerçek sıçrama örneklerinde sınanır.
- [ ] Kullanıcı düzenlenmiş klibi onaylar. Görünür kareler, sıra, süre ve pivotlar onaylı Revision ile yeniden açılır. Sonraki düzenlemeler yeniden onaya kadar bu Revision’ı korur.
- [ ] 64px yürüyüş/zıplamada yere basan karelerin ortak baseline’ını, havadaki root offset’ini ve clipping olmamasını karşılaştır.

[Phase Specification](../spec.md)

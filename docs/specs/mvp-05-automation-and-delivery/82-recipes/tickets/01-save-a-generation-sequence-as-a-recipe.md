# 01 — Save a Generation Sequence as a Recipe

**What to build:** Çalışan üretim ve düzeltme adımları değiştirilebilir girdileri ve seçilen teslimiyle tanımlanır; daha sonra aynı Recipe tekrar çalıştırılabilir.

**Blocked by:**

- [81.01 Job Dependencies](../../81-job-dependencies/tickets/01-job-dependencies.md) — önkoşula bağlı iş yürütme.
- [14.01 Remove the Background](../../../mvp-01-single-image-production/14-background-transparency/tickets/01-remove-the-background.md) — arka plandan ayrılmış aday.
- [24.01 Sprite Sheet Creation](../../../mvp-02-godot-game-assets/24-sprite-sheet/tickets/01-sprite-sheet-creation.md) — görünür karelerden paketlenmiş sprite sheet.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

- [ ] "Karakter üret, arka planı kaldır, sheet yap" zinciri reçete olur.
- [ ] Kullanıcı kaydettiği reçeteyi yeniden açtığında üretim, temizleme ve sheet hazırlama adımlarını kaydettiği sırada görür.

[Phase Specification](../spec.md)

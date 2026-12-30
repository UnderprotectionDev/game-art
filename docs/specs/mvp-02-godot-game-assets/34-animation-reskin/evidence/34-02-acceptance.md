# 34.02 · Karakter tutarlılığı ve Godot teslimi

Her koşuda tek bir geçici proje kullanıldı. macOS arm64 Electron gerçek ürün çekirdeğini ve Godot `4.8.stable.official.6b1d9928d` teslimini çalıştırdı. Sahte Codex, gönderilen PNG özetlerini kaydetti ve sabit test görselleri döndürdü.

## Girdiler ve çıktı

| Adım | Onaylı girdi veya üretilen kayıt | SHA-256 |
| --- | --- | --- |
| Goblin üretimi, Style rolü | Knight `873ebbd8-d9f1-4988-b9ac-579f1987e195` | `b52b9bf110490ed02897dc10846361aa4c9c4180eee675c29b0beb8eaf12ef79` |
| Reskin, Character rolü | Goblin `422ab02f-c370-4baa-98d2-569e493ef6d1` | `3b0c75b02534b7b37dee53b7c7fa2850ca09129b081d019b4cfe4fd45fc4d88d` |
| Reskin, Motion rolü | Knight walk `a4d02d26-bab6-48ce-89a2-0d39cb32eb58`, kare 3 | `183253cf404f1e81515076f3fb6531cfa17d98133c37b1f954c68c7af5d38586` |
| Reskin, ham çıktı | Dört poz içeren Goblin yürüyüşü `5782ba6b-3541-4600-9c45-10fff3d63b68` | `20e72cf27c759e1697c751df4b6e882b9702b96d6268208b46e57ce3ef5d80d9` |

Gönderilen hareket tarifi `Six-step walk to the right. Short, bouncy steps. Arms swing opposite the feet.` oldu. Goblin'in onaylı kaydı üretim Source'una bağlı kaldı. Kimlik ve hareket onayından sonra `1cd64875-cc5a-43d2-9b1d-4ab386256b99` Revision'ı Character Card'da `Goblin walk` olarak göründü. Knight kartında sekiz yön, `Low top-down` kamera açısı ve sekiz klip kontrol edildi.

## Kuzeybatı yenilemesi

Yan kamera açısıyla gelen kuzeybatı adayı reddedildi. İlk teslim ve bütün onaylı yön kayıtları aynı kaldı. Düzeltilen `walk_nw` onaylanınca yalnız kuzeybatı atlası ve ortak `knight_walk.tres` değişti. Diğer yedi yönün atlas baytları, Godot kareleri ve süreleri aynı kaldı. Godot sekiz yürüyüşü oynattı ve kaydedilen SpriteFrames'i yeniden açtığında aynı sonucu verdi.

[Teslim yolculuğu](../../../../../.claude/skills/verify-gameartcraft/journeys/direction-delivery.verify.ts) çalıştırıldığında Playwright artefaktları gönderim kayıtlarını, onaylı klibi, ilk ve son teslimi, yön özetlerini ve Godot sonuçlarını içerir. Tablodaki kimlikler `92f1be7d` paketli koşusuna aittir.

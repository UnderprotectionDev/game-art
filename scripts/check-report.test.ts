import { describe, expect, test } from "bun:test";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { checkReport } from "./check-report";

const valid = `# 07 · PNG içe aktarma

> **✅ Tamamlandı**
>
> Kabul kontrolleri geçti.

---

## Neler yapıldı?

**Bir PNG içe alabilirsin.**

---

## Nasıl test edilir?

### 1. Bir proje oluştur

1. **Project Name** alanına yapıştır:

   \`\`\`text
   Sample Project
   \`\`\`

2. **Create Project** düğmesini seç.

   > **Görmelisin**
   >
   > - Proje adı, yapıştırdığın metinle aynı

---

## Doğrulama

- **Integration · Geçti.** Kabul senaryosu sınandı.
`;

const check = (markdown: string, uiText?: string) =>
  checkReport(markdown, { reportDir: "/report", exists: () => true, uiText });
const messages = (markdown: string, uiText?: string) =>
  check(markdown, uiText).map((finding) => finding.message);

describe("checkReport", () => {
  test("accepts a report that follows the contract", () => {
    expect(
      check(
        valid,
        "<Button>Create Project</Button> <Label>Project Name</Label>"
      )
    ).toEqual([]);
  });

  test("keeps the repository example valid", () => {
    const reportDir = path.join(import.meta.dir, "../docs/specs");
    const example = path.join(reportDir, "report-example.md");
    const findings = checkReport(readFileSync(example, "utf-8"), {
      reportDir,
      exists: existsSync,
    });
    expect(findings).toEqual([]);
  });

  test("rejects a completed report with an open acceptance check", () => {
    const report = `${valid}\n---\n\n## Açık kalanlar\n\n- [ ] Paket senaryosu geçer.\n`;
    expect(messages(report)).toContain(
      "✅ Tamamlandı durumunda açık kabul kutusu olamaz."
    );
  });

  test("rejects checked acceptance boxes in open work", () => {
    const pending = valid.replace(
      "✅ Tamamlandı",
      "🟡 Uygulandı, doğrulama bekliyor"
    );
    const report = `${pending}\n---\n\n## Açık kalanlar\n\n- [x] Paket senaryosu geçer.\n- [X] Entegrasyon senaryosu geçer.\n- [ ] Doğrulama tamamlanır.\n`;
    expect(messages(report)).toEqual([
      "Açık kalanlar bölümünde yalnız açık kabul kutuları (- [ ]) kullanılır.",
      "Açık kalanlar bölümünde yalnız açık kabul kutuları (- [ ]) kullanılır.",
    ]);
  });

  test("requires an open acceptance check when verification is pending", () => {
    const pending = valid.replace(
      "✅ Tamamlandı",
      "🟡 Uygulandı, doğrulama bekliyor"
    );
    expect(messages(pending)).toContain(
      "Doğrulama bekleyen teslimde en az bir açık kabul kutusu olmalı."
    );
    const withDeployment = `${pending}\n---\n\n## Açık kalanlar\n\nGeliştirici test paketini kurar.\n`;
    expect(messages(withDeployment)).toContain(
      "Doğrulama bekleyen teslimde en az bir açık kabul kutusu olmalı."
    );
    const withOpenCheck = `${withDeployment}\n- [ ] Paket senaryosu geçer.\n`;
    expect(check(withOpenCheck)).toEqual([]);
  });

  test("requires an open acceptance check for a partial delivery", () => {
    const partial = valid.replace("✅ Tamamlandı", "🟡 Kısmi");
    expect(messages(partial)).toContain(
      "Kısmi teslimde en az bir açık kabul kutusu olmalı."
    );
    expect(
      check(partial + "\n---\n\n## Açık kalanlar\n\n- [ ] PNG içe aktarılır.\n")
    ).toEqual([]);
  });

  test("allows deployment instructions for completed deliveries and ignores fenced boxes", () => {
    const report = `${valid}\n---\n\n## Açık kalanlar\n\nGeliştirici test paketini kurar.\n\n\`\`\`text\n- [ ] Örnek girdi\n- [x] Örnek girdi\n\`\`\`\n`;
    expect(check(report)).toEqual([]);
  });

  test("rejects the legacy check-mark result lines", () => {
    const legacy = valid.replace(
      "   > **Görmelisin**\n   >\n   > - Proje adı, yapıştırdığın metinle aynı",
      "   > ✓ Başlık<br>\n   > ✓ Adres"
    );
    expect(messages(legacy)).toContain(
      "Sonuç bloğu `> **Görmelisin**` ile başlamalı."
    );
  });

  test("limits result items and their length", () => {
    const long = valid.replace(
      "   > - Proje adı, yapıştırdığın metinle aynı",
      [
        "   > - Bir",
        "   > - İki",
        "   > - Üç",
        "   > - Bu madde on kelimeden çok daha uzun olduğu için kabul edilmemeli",
      ].join("\n")
    );
    expect(messages(long)).toEqual([
      "Bir sonuç bloğunda en fazla 3 madde olabilir.",
      "Sonuç maddesi 11 kelime; en fazla 10.",
    ]);
  });

  test("requires step blocks to align with the item text", () => {
    const flush = valid
      .replace(
        "   ```text\n   Sample Project\n   ```",
        "```text\nSample Project\n```"
      )
      .replace(
        "   > **Görmelisin**\n   >\n   > - ",
        "> **Görmelisin**\n>\n> - "
      );
    expect(messages(flush)).toEqual([
      "Adımdaki kod bloğu madde metniyle aynı hizada (üç boşluk) olmalı.",
      "Paragraf “2.” ile başlıyor; görüntüleyici bunu 2'den başlayan liste yapar.",
      "Sonuç bloğu onu doğuran adımın altında, üç boşluk girintili olmalı.",
    ]);
  });

  test("flags a paragraph the viewer would turn into a numbered list", () => {
    const report = valid.replace(
      "### 1. Bir proje oluştur\n",
      "### 1. Bir proje oluştur\n\n2. denemedeki kayıtla devam et.\n"
    );
    expect(messages(report)).toContain(
      "Paragraf “2.” ile başlıyor; görüntüleyici bunu 2'den başlayan liste yapar."
    );
  });

  test("flags leftovers, inline alert markers and broken structure", () => {
    const report = valid
      .replace("**✅ Tamamlandı**", "**Bitti**")
      .replace("**Bir PNG içe alabilirsin.**", "[Kalın cümle] <!-- not -->")
      .replace(
        "\n---\n\n## Neler yapıldı?",
        "\n> [!WARNING] Migration uygula.\n\n## Neler yapıldı?"
      )
      .replace("## Doğrulama", "#### Doğrulama");
    expect(messages(report)).toEqual([
      "Durum etiketi şunlardan biri olmalı: ❌ Engelli / 🟡 Kısmi / 🟡 Uygulandı, doğrulama bekliyor / ✅ Tamamlandı",
      "`> [!WARNING]` kendi satırında durmalı; aksi halde kutu oluşmaz.",
      "Ana bölümden önce `---` ayracı olmalı.",
      "`<!-- -->` notu kaldırılmalı.",
      "Yer tutucu kalmış: [Kalın cümle]",
      "`---` yalnız ana bölüm başlığından önce gelir.",
      "`####` görüntüleyicide gövde metniyle aynı boyda; kullanma.",
      "Zorunlu bölüm eksik: Doğrulama",
    ]);
  });

  test("requires decision headings and outcome labels", () => {
    const report = valid.replace(
      "---\n\n## Doğrulama\n\n- **Integration · Geçti.** Kabul senaryosu sınandı.",
      "---\n\n## Teknik değişiklikler\n\n### ![](icons/orpc.png) oRPC · Okuma\n\n### Yalnız sahibine okuma\n\n---\n\n## Doğrulama\n\n- **Code review.** Açık bulgu yok.\n- **Integration · Sınanmadı.** Ortam yok."
    );
    expect(messages(report)).toEqual([
      "Teknik başlık kararla başlar; ikonu ve teknoloji adını başlığın altındaki satıra taşı.",
      "Doğrulama maddesi `**Grup · Sonuç.**` içermeli; sonuç: Geçti / Başarısız / Atlandı / Sınanmadı / Kayıt yok",
    ]);
  });

  test("checks actual links in headings and ignores literal link syntax in inline code", () => {
    const report = valid
      .replace(
        "### 1. Bir proje oluştur",
        "### 1. [Bir proje oluştur](missing.md)"
      )
      .replace("**Bir PNG içe alabilirsin.**", "`[Örnek](literal.md)`");
    expect(
      checkReport(report, { reportDir: "/report", exists: () => false }).map(
        (f) => f.message
      )
    ).toEqual(["Yerel bağlantı veya görsel yok: missing.md"]);
  });

  test("requires result labels for all Markdown verification bullets", () => {
    const report = valid.replace(
      "- **Integration · Geçti.** Kabul senaryosu sınandı.",
      "* **Integration.** Kabul senaryosu sınandı.\n+ **Paket.** Sınanmadı."
    );
    expect(messages(report)).toEqual(
      Array(2).fill(
        "Doğrulama maddesi `**Grup · Sonuç.**` içermeli; sonuç: Geçti / Başarısız / Atlandı / Sınanmadı / Kayıt yok"
      )
    );
  });

  test("reports missing local links but ignores web links", () => {
    const report = `${valid}\n[Spec](missing.md:12) · [PR](https://github.com/o/r/pull/1)\n`;
    const findings = checkReport(report, {
      reportDir: "/report",
      // path.resolve adds the drive letter on Windows; compare platform paths.
      exists: (file) => file !== path.resolve("/report", "missing.md"),
    });
    expect(findings.map((finding) => finding.message)).toEqual([
      "Yerel bağlantı veya görsel yok: missing.md:12",
    ]);
  });

  test("checks bold labels against visible UI text", () => {
    const findings = check(
      valid,
      '<Label>Project Name</Label> <Button aria-label="Create Project">x</Button>'
    );
    expect(findings).toEqual([
      {
        line: 25,
        level: "error",
        message:
          "**Create Project** yalnız aria-label içinde; ekranda görünen metni kullan.",
      },
    ]);
    const numbered = valid.replace("**Create Project**", "**Candidate 2**");
    expect(
      check(
        numbered,
        `<Label>Project Name</Label> <p>{\`Candidate \${number}\`}</p>`
      )
    ).toEqual([]);
    expect(
      check(numbered, "<Label>Project Name</Label> <p>Candidate {number}</p>")
    ).toEqual([]);
    expect(
      messages(numbered, "<Label>Project Name</Label> interface Candidate {\n}")
    ).toEqual([
      "**Candidate 2** kaynakta bulunamadı; görünen metni bileşende doğrula.",
    ]);
    expect(check(valid, "<Label>Project Name</Label>")).toEqual([
      {
        line: 25,
        level: "warning",
        message:
          "**Create Project** kaynakta bulunamadı; görünen metni bileşende doğrula.",
      },
    ]);
  });
});

describe("GameArtCraft report delivery", () => {
  test("accepts spec, ticket and non-spec headings, including Windows line endings", () => {
    for (const id of ["07", "07.01", "95.02", "Teslim"]) {
      expect(
        check(valid.replace("# 07", `# ${id}`).replaceAll("\n", "\r\n"))
      ).toEqual([]);
    }
    expect(messages(valid.replace("# 07", "# 7"))).toContain(
      "İlk satır `# NN · Spec adı`, `# NN.NN · Ticket adı` veya `# Teslim · Görev adı` biçiminde olmalı."
    );
  });

  test("keeps a fence with an info string inside a literal code block", () => {
    const nested = valid.replace(
      "   Sample Project",
      "   ```js\n   Sample Project"
    );
    expect(check(nested)).toEqual([]);
  });

  test("requires absolute local links only in delivery mode", () => {
    const report = valid.replace(
      "**Bir PNG içe alabilirsin.**",
      "**Bir PNG içe alabilirsin.**\n\n[Spec](spec.md)"
    );
    const opts = { reportDir: "/report", exists: () => true };
    expect(checkReport(report, opts)).toEqual([]);
    expect(
      checkReport(report, { ...opts, delivery: true }).map((f) => f.message)
    ).toEqual([
      "Teslimde yerel bağlantı veya görsel mutlak yol olmalı: spec.md",
    ]);
    const absolute = report.replace("(spec.md)", "(/repo/spec.md)");
    expect(checkReport(absolute, { ...opts, delivery: true })).toEqual([]);
  });

  test("rejects unclosed fenced content", () => {
    expect(messages(valid + "\n```text\n")).toContain("Kod bloğu kapatılmalı.");
  });

  test("delivery checks repo-external location, copied icons and their attribution", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "game-art-delivery-"));
    const repoDir = path.resolve(import.meta.dir, "..");
    const catalogDir = path.join(repoDir, "docs/specs/report-icons");
    const cli = path.join(import.meta.dir, "check-report.ts");
    const file = path.join(dir, "implementation.md");
    const icons = path.join(dir, "icons");
    // Exercise the real package on disk without launching Bun and scanning
    // every UI source again for each change to the icon directory.
    const errors = (report = file) =>
      checkReport(readFileSync(report, "utf-8"), {
        delivery: true,
        exists: existsSync,
        reportDir: path.dirname(report),
      })
        .filter((finding) => finding.level === "error")
        .map((finding) => finding.message);
    const expectInvalid = (message: string) => {
      expect(errors()).toContainEqual(expect.stringContaining(message));
    };
    const catalog = readFileSync(
      path.join(catalogDir, "README.md"),
      "utf-8"
    ).replaceAll("\r\n", "\n");
    try {
      mkdirSync(icons);
      writeFileSync(file, valid + `\n![](${catalogDir}/rust.png)\n`);
      expectInvalid("icons/");

      copyFileSync(
        path.join(catalogDir, "rust.png"),
        path.join(icons, "rust.png")
      );
      writeFileSync(file, valid + `\n![](${icons}/rust.png)\n`);
      expectInvalid("ATTRIBUTION.md");

      const credit =
        catalog.split("## Kaynak ve lisans\n")[1]?.split("\n## ")[0] ?? "";
      const row =
        catalog
          .split("\n")
          .find((line) => line.startsWith("| ![](rust.png)")) ?? "";
      writeFileSync(
        path.join(icons, "ATTRIBUTION.md"),
        `# İkon atıfları\n\n## Kaynak ve lisans\n${credit}\n${row}\n`
      );
      expectInvalid("LUCIDE-LICENSE");
      for (const name of readdirSync(catalogDir).filter((name) =>
        name.includes("LICENSE")
      )) {
        copyFileSync(path.join(catalogDir, name), path.join(icons, name));
      }
      expect(errors()).toEqual([]);

      const attribution = path.join(icons, "ATTRIBUTION.md");
      writeFileSync(attribution, `## Kaynak ve lisans\n${credit}`);
      expectInvalid("ikonun katalog satırını içermeli: rust.png");
      writeFileSync(
        attribution,
        `## Kaynak ve lisans\n${credit}\n${row}\n`.replaceAll("\n", "\r\n")
      );
      expect(errors()).toEqual([]);
      copyFileSync(
        path.join(catalogDir, "cargo.png"),
        path.join(icons, "rust.png")
      );
      expectInvalid("katalogdaki PNG ile aynı olmalı: rust.png");
      copyFileSync(
        path.join(catalogDir, "rust.png"),
        path.join(icons, "rust.png")
      );
      expect(errors()).toEqual([]);
      const alternate = path.join(dir, "renamed.md");
      copyFileSync(file, alternate);
      const run = (report: string) =>
        Bun.spawnSync([
          process.execPath,
          cli,
          report,
          "--delivery",
          "--src",
          icons,
        ]);
      expect(run(file).exitCode).toBe(0);
      const renamed = run(alternate);
      expect(renamed.exitCode).toBe(1);
      expect(renamed.stdout.toString()).toContain(
        "adı implementation.md olmalı"
      );

      writeFileSync(file, valid + `\n![Rust logo](${catalogDir}/rust.png)\n`);
      expectInvalid("alternatif metni boş olmalı");
      writeFileSync(file, valid + `\n![Rust logo](${icons}/rust.png)\n`);
      expectInvalid("alternatif metni boş olmalı");

      const otherCheckout = path.join(dir, "other-checkout");
      expect(
        Bun.spawnSync(["git", "init", "--quiet", otherCheckout]).exitCode
      ).toBe(0);
      const otherReport = path.join(otherCheckout, "implementation.md");
      writeFileSync(otherReport, valid);
      expect(errors(otherReport)).toContain(
        "Teslim raporu repo dışında olmalı."
      );

      const inside = mkdtempSync(path.join(repoDir, ".report-test-"));
      try {
        const internal = path.join(inside, "implementation.md");
        writeFileSync(internal, valid);
        expect(errors(internal)).toContain(
          "Teslim raporu repo dışında olmalı."
        );
      } finally {
        rmSync(inside, { recursive: true, force: true });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("CLI distinguishes incorrect usage from invalid reports", () => {
    const cli = path.join(import.meta.dir, "check-report.ts");
    const run = Bun.spawnSync([process.execPath, cli]);
    expect(run.exitCode).toBe(2);
    expect(run.stderr.toString()).toContain("Usage:");
    expect(run.stderr.toString()).not.toContain("at <anonymous>");
  });

  test("CLI accepts valid reports, rejects invalid reports and reads multiple UI roots", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "game-art-report-"));
    try {
      const file = path.join(dir, "implementation.md");
      const renderer = path.join(dir, "renderer");
      const ui = path.join(dir, "ui");
      mkdirSync(renderer);
      mkdirSync(ui);
      writeFileSync(
        path.join(renderer, "project.tsx"),
        "<Label>Project Name</Label>"
      );
      writeFileSync(
        path.join(ui, "button.tsx"),
        "<Button>Create Project</Button>"
      );
      const run = () =>
        Bun.spawnSync([
          process.execPath,
          path.join(import.meta.dir, "check-report.ts"),
          file,
          "--src",
          renderer,
          "--src",
          ui,
        ]);
      writeFileSync(file, valid);
      const good = run();
      expect(good.exitCode).toBe(0);
      expect(good.stdout.toString()).toContain("0 error, 0 warning");
      writeFileSync(
        file,
        valid + "\n---\n\n## Açık kalanlar\n\n- [ ] Paket testi geçer.\n"
      );
      const bad = run();
      expect(bad.exitCode).toBe(1);
      expect(bad.stdout.toString()).toContain("1 error");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Report icon catalog", () => {
  test("lists each local PNG exactly once at the report's 24×24 size", () => {
    const dir = path.join(import.meta.dir, "../docs/specs/report-icons");
    const catalog = readFileSync(path.join(dir, "README.md"), "utf-8");
    const listed = Array.from(
      catalog.matchAll(/^\| !\[\]\(([^)]+\.png)\)/gmu),
      (match) => match[1]
    ).sort();
    const files = readdirSync(dir)
      .filter((file) => file.endsWith(".png"))
      .sort();
    expect(listed).toEqual(files);
    for (const match of catalog.matchAll(/\]\(([^)]+)\)/gu)) {
      const target = match[1];
      if (target && !target.startsWith("https://")) {
        expect(existsSync(path.resolve(dir, target))).toBe(true);
      }
    }
    for (const file of files) {
      const png = readFileSync(path.join(dir, file));
      expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(png.subarray(12, 16).toString("ascii")).toBe("IHDR");
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([24, 24]);
    }
  });
});

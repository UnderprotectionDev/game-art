# Fix pass for the docs/references/landing/ tables

A script turned a messy list into tables, but the result has errors. Fix every row in your assigned files. Leave the file structure as it is: H1, the intro line, the one table, and the footer link.

## Problems to fix
1. **Placeholder descriptions.** Any "Ne yapıyor" cell that reads "Ayrıntı yok, yalnız referans" needs a real description.
   - First look the component up in the per-site visual review reports: `/Users/underprotection/worktrees/t3/game-art-craft/t3-6958cefd-e6e6379007c13a77/docs/references/landing-review/g1.md` … `g6.md` and `reactbits.md`.
   - If the reports don't describe it, open the URL (curl, or Playwright from the repo's node_modules) and write what it does.
   - Write in Turkish, at most about 12 words.
2. **Copied or truncated cells.** Some rows repeat the previous row's text or got cut mid-phrase. Examples: `8 özelliği ("EDIT WITH WORDS"`, and "noktalı piksel harfler düşer" on five different Pro components. Write each row's own correct text.
3. **Wrong URLs.** Some rows reuse a neighbour's URL. Example: gravity-letters, text-morph, cipher-reveal and domino-lettering all point to `.../stipple-type`.
   - Find each component's real page. ReactBits Pro components follow the pattern `https://pro.reactbits.dev/docs/components/<slug>`. Skiper demos follow `https://skiper-ui.com/v1/skiperN`. The reports also contain many exact URLs.
   - Check every URL you set with `curl -s -o /dev/null -L -m 15 -A "Mozilla/5.0" -w "%{http_code}"`. Keep it only if it returns 200 (429 is fine for ui.elevenlabs.io).
   - If no real page exists, use the library's index page, and write "(sayfa: kütüphane ana sayfası)" in the description.
4. **The "GameArtCraft'ta nerede" cell.** Make it specific to the row. Say which landing section uses it and how, in at most about 10 words. Don't repeat one shared label for a whole group.
5. **Rows of little value.** Delete rows that the reports call weak or generic, and rows that duplicate another row in the same table. Renumber the rows afterwards.

## Do not change
- The column set: `| # | Bileşen | Kütüphane | Ücret | Ne yapıyor | GameArtCraft'ta nerede |`
- The order: free first, then "?", then paid.
- Never invent URLs.

## Before replying
Run the curl check on every URL in your files and report:
- the number of rows per file
- how many placeholders remain (must be 0)
- any non-200 URLs

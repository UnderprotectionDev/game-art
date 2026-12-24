import "@/features/product/ui/views/night-page.css";

export function Downloads() {
  return (
    <main className="night-page">
      <a className="night-mark" href="/">
        <img src="/art/logo.svg" width={32} height={32} alt="" />
        GameArtCraft
      </a>
      <h1>Download for macOS</h1>
      <p>
        A verified Mac build isn’t available yet. It will be offered here, for
        Apple silicon. Until then you can walk through the sample world. AI
        generation needs a ChatGPT account and Codex on your Mac.
      </p>
      <a className="night-action" href="/">
        Walk the world
      </a>
    </main>
  );
}

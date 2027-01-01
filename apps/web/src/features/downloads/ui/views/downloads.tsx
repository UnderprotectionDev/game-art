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
        A verified build for Apple silicon Macs is not available yet. You can
        explore the sample world in your browser. In the app, AI generation
        needs a ChatGPT account and Codex on your Mac.
      </p>
      <a className="night-action" href="/">
        Walk the world
      </a>
    </main>
  );
}

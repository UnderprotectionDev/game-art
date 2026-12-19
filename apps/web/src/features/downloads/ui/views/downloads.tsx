import "@/features/product/ui/views/landing.css";

export function Downloads() {
  return (
    <main className="landing release">
      <header>
        <a className="mark" href="/">
          <img src="/art/logo.svg" width={42} height={42} alt="" />
          GameArtCraft
        </a>
        <a href="/">← Home</a>
      </header>
      <section>
        <small>Apple silicon</small>
        <h1>Download for macOS</h1>
        <p>
          A verified Mac build isn’t available yet. You can try the sample
          artwork in the meantime.
        </p>
        <a href="/#library" className="action">
          Explore PNG samples →
        </a>
      </section>
    </main>
  );
}

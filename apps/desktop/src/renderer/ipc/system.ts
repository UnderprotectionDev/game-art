declare global {
  interface Window {
    gameArtCraftDesktop: {
      chooseCodexExecutable: () => Promise<boolean>;
    };
  }
}

export async function chooseCodexExecutable() {
  return await window.gameArtCraftDesktop.chooseCodexExecutable();
}

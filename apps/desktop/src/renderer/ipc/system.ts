declare global {
  interface Window {
    gameArtCraftDesktop: {
      chooseProjectFolder: () => Promise<string | null>;
      chooseCodexExecutable: () => Promise<boolean>;
    };
  }
}

export async function chooseCodexExecutable() {
  return await window.gameArtCraftDesktop.chooseCodexExecutable();
}

export async function chooseProjectFolder() {
  return await window.gameArtCraftDesktop.chooseProjectFolder();
}

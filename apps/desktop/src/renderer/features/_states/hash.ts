// The hash as last seen on a hashchange. Main only talks to the page at its
// exact URL, so the editor scene briefly drops the hash to reach the core.
let currentHash = location.hash;
window.addEventListener("hashchange", () => {
  currentHash = location.hash;
});
export function withoutHash(run: () => void) {
  const saved = currentHash;
  history.replaceState(null, "", location.pathname + location.search);
  let restored = false;
  run();
  return () => {
    if (!restored && location.hash === "") {
      history.replaceState(
        null,
        "",
        location.pathname + location.search + saved
      );
    }
    restored = true;
  };
}

export const hashSnapshot = () => currentHash;

export function readHash() {
  return new URLSearchParams(currentHash.slice(1));
}

export const subscribe = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => {
    window.removeEventListener("hashchange", listener);
  };
};

export function setParam(key: string, value: string | null) {
  const params = readHash();
  if (value === null) {
    params.delete(key);
  } else {
    params.set(key, value);
  }
  const hash = params.toString().replaceAll("=&", "&");
  location.hash = hash.endsWith("=") ? hash.slice(0, -1) : hash;
}

export function statesRequested() {
  return readHash().has("__states");
}

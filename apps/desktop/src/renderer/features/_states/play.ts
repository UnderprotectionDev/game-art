// Throwaway state workbench: the steps a person takes to reach a state.
export function staticAction() {
  // Fixed scenes expose controls without navigating away from the state.
}

async function tick(ms = 60) {
  const { promise, resolve } = Promise.withResolvers<null>();
  setTimeout(() => {
    resolve(null);
  }, ms);
  await promise;
}

export async function find<T extends HTMLElement = HTMLElement>(
  root: ParentNode,
  selector: string,
  text?: string | RegExp,
  timeout = 4000
): Promise<T> {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const match = [...root.querySelectorAll<T>(selector)].find((element) => {
      if (text === undefined) {
        return true;
      }
      const content = element.textContent?.trim() ?? "";
      return typeof text === "string" ? content === text : text.test(content);
    });
    if (match !== undefined) {
      return match;
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- Each probe waits for the preceding render.
    await tick();
  }
  throw new Error(`[states] not found: ${selector} ${String(text ?? "")}`);
}

export async function click(
  root: ParentNode,
  selector: string,
  text?: string | RegExp
) {
  const element = await find(root, selector, text);
  element.click();
  await tick(120);
}

function press(element: HTMLElement | undefined) {
  for (const name of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
    element?.dispatchEvent(
      new PointerEvent(name, { bubbles: true, pointerType: "mouse" })
    );
  }
  element?.click();
}

function hasInk(canvas: HTMLCanvasElement) {
  const pixel = canvas
    .getContext("2d")
    ?.getImageData(canvas.width / 2, canvas.height / 2, 1, 1);
  return (pixel?.data[3] ?? 0) > 0;
}

/** Waits until every canvas that matches shows its picture. */
export async function painted(root: ParentNode, selector: string) {
  await find(root, selector);
  const canvases = [...root.querySelectorAll<HTMLCanvasElement>(selector)];
  const started = Date.now();
  while (!canvases.every(hasInk)) {
    if (Date.now() - started > 4000) {
      throw new Error(`[states] nothing painted: ${selector}`);
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- Each probe waits for the picture.
    await tick();
  }
}

/** Opens a select and takes one of its options. */
export async function pick(trigger: HTMLElement | undefined, option: RegExp) {
  press(trigger);
  const choice = await find(document, '[role="option"]', option);
  // The list ignores a press that comes with the one that opened it.
  await tick(500);
  choice.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
  press(choice);
  await tick(300);
}

export async function type(root: ParentNode, selector: string, value: string) {
  const input = await find<HTMLInputElement>(root, selector);
  // oxlint-disable-next-line typescript/unbound-method -- The native setter is immediately called with this input.
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await tick(120);
}

export { tick };

/** Type into the field a visible label names, then commit it with Enter. */
export async function fill(root: ParentNode, label: string, value: string) {
  const named = await find<HTMLLabelElement>(
    root,
    "label",
    new RegExp(`${RegExp.escape(label)}$`, "u")
  );
  const target = named.htmlFor
    ? document.querySelector(`#${CSS.escape(named.htmlFor)}`)
    : named.querySelector("input");
  const input =
    target instanceof HTMLInputElement
      ? target
      : await find<HTMLInputElement>(root, `input[aria-label="${label}"]`);
  input.focus();
  // oxlint-disable-next-line typescript/unbound-method -- The native setter is immediately called with this input.
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  input.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
  );
  input.blur();
  await tick(300);
}

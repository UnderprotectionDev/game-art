import { noise } from "./draw";

type Context = CanvasRenderingContext2D;
/** Size of the canvas in art pixels, and the clock. */
interface Air {
  width: number;
  height: number;
  time: number;
}

/** Fireflies drift over the grass. */
function drawNight(context: Context, { width, height, time }: Air) {
  context.fillStyle = "#eaff8f";
  for (let index = 0; index < 26; index += 1) {
    if (Math.sin(time / 420 + index * 2.3) > 0) {
      const size = 1 + (index % 2);
      const x = noise(index, 8) * width + Math.sin(time / 1300 + index) * 14;
      const y =
        height - 44 - noise(index, 9) * 70 + Math.cos(time / 900 + index) * 6;
      context.fillRect(Math.round(x), Math.round(y), size, size);
    }
  }
}

/** Sparks of the northern light float up. */
function drawAurora(context: Context, { width, height, time }: Air) {
  const colours = ["#8dffd2", "#5ce0c8", "#c9a2ff", "#ffffff"];
  for (let index = 0; index < 54; index += 1) {
    const age = (time / (9000 + noise(index, 2) * 9000) + noise(index, 4)) % 1;
    const x = noise(index, 6) * width + Math.sin(time / 1500 + index) * 9;
    const y = height - 36 - age * height * 0.85;
    const reach = Math.sin(time / 300 + index * 1.7) > 0.6 ? 1 : 0;
    context.fillStyle = colours[index % colours.length] ?? "#fff";
    context.globalAlpha = Math.min(1, age * 6, (1 - age) * 2);
    context.fillRect(Math.round(x) - reach, Math.round(y), 1 + reach * 2, 1);
    context.fillRect(Math.round(x), Math.round(y) - reach, 1, 1 + reach * 2);
  }
  context.globalAlpha = 1;
}

/** Blossom crosses the valley on the morning wind. */
function drawDawn(context: Context, { width, height, time }: Air) {
  const colours = ["#ffd3dc", "#ff8fab", "#fff1d6"];
  for (let index = 0; index < 46; index += 1) {
    const speed = 0.016 + noise(index, 3) * 0.02;
    const x =
      ((noise(index, 7) * (width + 40) + time * speed) % (width + 40)) - 20;
    const y =
      ((noise(index, 1) * height + time * speed * 0.4) % height) +
      Math.sin(time / 700 + index) * 7;
    const isFlat = Math.floor(time / 260 + index) % 2 === 0;
    context.fillStyle = colours[index % colours.length] ?? "#fff";
    context.fillRect(
      Math.round(x),
      Math.round(y),
      isFlat ? 3 : 2,
      isFlat ? 1 : 2
    );
  }
}

function drawSnow(context: Context, { width, height, time }: Air) {
  for (let index = 0; index < 150; index += 1) {
    const depth = noise(index, 3);
    const speed = 0.008 + depth * 0.02;
    const x =
      (noise(index, 7) * width +
        time * speed * 0.45 +
        Math.sin(time / 1100 + index) * 5) %
      width;
    const y = (noise(index, 1) * height + time * speed) % height;
    const size = 1 + Number(depth > 0.45) + Number(depth > 0.82);
    context.fillStyle = depth > 0.45 ? "#ffffff" : "#cfe6f7";
    context.fillRect(Math.round(x), Math.round(y), size, size);
  }
}

/** What moves between the visitor and the valley. */
export const WEATHER = {
  Night: drawNight,
  Aurora: drawAurora,
  Dawn: drawDawn,
  Snow: drawSnow,
};

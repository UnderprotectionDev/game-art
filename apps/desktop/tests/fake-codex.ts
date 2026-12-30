/*
 * A fake Codex app-server for visual Electron tests. Each request reads its behaviour from
 * `plan-<n>` and its PNG from `png-<n>` in the provider home, so the test
 * steers slot outcomes without touching product code. `images-<n>` is what it
 * reports about the images it was sent: `all`, `some` (only the first), `none`
 * (the default), `unknown` (one it was never sent) or `absent` (no report).
 * `reference-limit` sets the image capacity for the next connection check.
 */
export function fakeCodexProvider(home: string, png: string) {
  return `#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
const home = ${JSON.stringify(home)};
const fallback = ${JSON.stringify(png)};
if (process.argv[2] === "--version") {
  console.log("codex-cli 0.174.0");
  process.exit(0);
}
const file = name => path.join(home, name);
const read = name => fs.existsSync(file(name)) ? fs.readFileSync(file(name), "utf-8").trim() : undefined;
const send = value => console.log(JSON.stringify(value));
const notify = (method, params) => send({method, params});
const response = (id, result) => send({id, result});
const quota = () => {
  const mode = read("quota");
  if (mode === undefined) return {usedPercent: 0};
  return mode === "unknown" ? {usedPercent: 100} : {usedPercent: 100, resetsAt: Math.floor(Date.now() / 1000) + 4980};
};
let threadId;
let turnId;
let number;
const lines = readline.createInterface({input: process.stdin});
const timers = [];
lines.on("close", () => timers.forEach(clearInterval));
const waitFor = (name, then) => {
  const timer = setInterval(() => {
    if (fs.existsSync(file(name))) {
      clearInterval(timer);
      then();
    }
  }, 25);
  timers.push(timer);
};
lines.on("line", line => {
  const request = JSON.parse(line);
  switch (request.method) {
    case "initialize":
      response(request.id, {codexHome: home, platformFamily: "unix", platformOs: "macos", userAgent: "fixture"});
      break;
    case "account/read":
      response(request.id, {requiresOpenaiAuth: true, account: {type: "chatgpt", email: read("account") ?? null, planType: "pro"}});
      break;
    case "modelProvider/capabilities/read": {
      const limit = read("reference-limit");
      notify("account/updated", {authMode: "chatgpt", planType: "pro", reason: "workspaceRoutingReady"});
      response(request.id, {imageGeneration: true, webSearch: true, referenceLimit: limit === undefined ? undefined : Number(limit)});
      break;
    }
    case "account/rateLimits/read":
      response(request.id, {rateLimits: {limitId: "codex", primary: quota()}});
      break;
    case "config/read":
      response(request.id, {config: {}});
      break;
    case "thread/start":
      number = (Number(read("count") ?? "0")) + 1;
      threadId = "thread-" + number;
      turnId = "turn-" + number;
      response(request.id, {thread: {id: threadId, environments: []}});
      break;
    case "mcpServerStatus/list":
      response(request.id, {data: [], nextCursor: null});
      break;
    case "turn/start": {
      fs.writeFileSync(file("count"), String(number));
      const n = number;
      const thread = threadId;
      const turn = turnId;
      const terminal = (status, error) => notify("turn/completed", {threadId: thread, turn: {id: turn, status, error}});
      const sent = request.params.input
        .filter(item => item.type === "localImage")
        .map(item => ({path: item.path, sha256: crypto.createHash("sha256").update(fs.readFileSync(item.path)).digest("hex")}));
      const inputImages = {
        all: sent,
        some: sent.slice(0, 1),
        none: [],
        unknown: [{path: "/elsewhere.png", sha256: "0".repeat(64)}],
        absent: undefined,
      }[read("images-" + n) ?? "none"];
      const image = () => {
        const artifact = path.join(home, "generated_images", thread, "image.png");
        fs.mkdirSync(path.dirname(artifact), {recursive: true});
        fs.copyFileSync(read("png-" + n) ?? fallback, artifact);
        const item = {type: "imageGeneration", id: "image", status: "completed", savedPath: artifact, inputImages};
        notify("item/started", {threadId: thread, turnId: turn, item: {type: "imageGeneration", id: "image", status: "in_progress"}});
        notify("item/completed", {threadId: thread, turnId: turn, item});
      };
      const finish = mode => {
        switch (mode) {
          case "fail":
            terminal("failed", {message: "Synthetic generation failure", codexErrorInfo: null, additionalDetails: null});
            break;
          case "missing":
            terminal("completed", null);
            break;
          case "interrupted":
            terminal("interrupted", null);
            break;
          case "cutoff":
            image();
            terminal("interrupted", null);
            break;
          case "hold":
            image();
            waitFor("release-" + n, () => terminal("completed", null));
            break;
          case "pending":
            waitFor("release-" + n, () => finish(read("plan-" + n) ?? "ok"));
            break;
          case "image-limit":
            notify("item/started", {threadId: thread, turnId: turn, item: {type: "imageGeneration", id: "image", status: "in_progress"}});
            notify("item/completed", {threadId: thread, turnId: turn, item: {type: "imageGeneration", id: "image", status: "failed", failure: {type: "usageLimitExceeded", limitId: "image-bucket", resetsAt: Math.floor(Date.now() / 1000) + 4980}}});
            terminal("failed", {message: "Quota exhausted", codexErrorInfo: "usageLimitExceeded"});
            break;
          case "quota":
            image();
            terminal("completed", null);
            fs.writeFileSync(file("quota"), "yes");
            break;
          default:
            image();
            terminal("completed", null);
        }
      };
      const mode = read("plan-" + n) ?? "ok";
      if (mode === "unknown") {
        send({id: request.id, error: {code: -32603, message: "Internal error"}});
        return;
      }
      response(request.id, {turn: {id: turn, status: "inProgress"}});
      if (mode === "pending") {
        fs.writeFileSync(file("plan-" + n), "ok");
      }
      finish(mode);
      break;
    }
    case "turn/interrupt":
      response(request.id, {});
      if (!fs.existsSync(file("slow-interrupt"))) {
        notify("turn/completed", {threadId, turn: {id: turnId, status: "interrupted", error: null}});
      }
      break;
  }
});
`;
}

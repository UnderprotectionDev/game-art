import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { javascriptCodexEnvironment } from "./offline-codex-environment";

/** What the fake Codex answers on the next connection check. */
export interface ConnectionReply {
  account:
    | { type: "chatgpt"; email: string | null; planType: string }
    | { type: "apiKey" }
    | null;
  imageGeneration?: boolean;
  /** Without a percentage, the server exits when it is asked for usage. */
  usedPercent?: number;
  fault?: "expired" | "protocol";
  versionDelay?: number;
}

// The app passes providers an allowlist of environment variables, so the reply
// file sits next to the executable. Windows locks a running codex.exe; changing
// this file lets a test change the answer without replacing the binary.
const fixture = `#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
const executable = process.platform === "win32" ? process.execPath : process.argv[1];
const read = () => JSON.parse(readFileSync(executable + ".reply.json", "utf-8"));
if (process.argv[2] === "--version") {
  setTimeout(() => console.log("codex-cli 0.174.0"), read().versionDelay ?? 0);
} else {
  createInterface({ input: process.stdin }).on("line", (line) => {
    const { id, method } = JSON.parse(line);
    if (id === undefined) return;
    const reply = read();
    const send = (value) => console.log(JSON.stringify({ id, ...value }));
    switch (method) {
      case "initialize":
        send({ result: reply.fault === "protocol" ? {} : { codexHome: process.env.CODEX_HOME, platformFamily: "unix", platformOs: "macos", userAgent: "fixture" } });
        break;
      case "account/read":
        send(reply.fault === "expired"
          ? { error: { code: -32603, message: "workspace routing discovery unauthorized (401)" } }
          : { result: { account: reply.account, requiresOpenaiAuth: true } });
        break;
      case "modelProvider/capabilities/read":
        send({ result: { imageGeneration: reply.imageGeneration ?? true, webSearch: true } });
        break;
      case "account/rateLimits/read":
        if (reply.usedPercent === undefined) process.exit(0);
        send({ result: { rateLimits: { limitId: "codex", primary: { usedPercent: reply.usedPercent, windowDurationMins: 300, resetsAt: 1900000000 }, secondary: { usedPercent: 61, windowDurationMins: 10080 } } } });
        break;
    }
  });
}
`;

/** Installs a fake Codex that only answers connection checks. */
export function connectionCodex(directory: string, initial: ConnectionReply) {
  mkdirSync(directory, { recursive: true });
  const env = javascriptCodexEnvironment(
    directory,
    resolve(directory, "home"),
    fixture
  );
  const binary = resolve(
    directory,
    process.platform === "win32" ? "codex.exe" : "codex"
  );
  const reply = (value: ConnectionReply) => {
    writeFileSync(`${binary}.reply.json`, JSON.stringify(value));
  };
  reply(initial);
  return { binary, env, reply };
}

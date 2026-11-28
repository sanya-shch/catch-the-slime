#!/usr/bin/env node
// Runs the tests in a real browser:
//   1. bundles every tests/*.test.ts with esbuild (PixiJS and Howler are replaced
//      by the headless mocks in tests/mocks),
//   2. serves the bundle and public/assets from a tiny local server,
//   3. opens each test file in a fresh Chromium context and prints the results.
//
//   npm test                 run everything
//   npm test -- storage      run only files whose name contains "storage"

import { createServer } from "node:http";
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

let build, chromium;
try {
  ({ build } = await import("esbuild"));
  ({ chromium } = await import("playwright"));
} catch (error) {
  console.error(`Missing dev dependencies - run \`npm install\` first.\n(${error.message})`);
  process.exit(2);
}

const testsDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(testsDir, "..");
const publicDir = join(root, "public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".mp3": "audio/mpeg",
};

const PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="/assets/style.css"></head>
<body><div id="game" class="game"></div><script src="/bundle.js"></script></body></html>`;

const filter = process.argv.slice(2).filter((arg) => !arg.startsWith("-"));
const files = readdirSync(testsDir)
  .filter((name) => name.endsWith(".test.ts"))
  .filter((name) => filter.length === 0 || filter.some((part) => name.includes(part)))
  .sort();

if (files.length === 0) {
  console.error("No test files match.");
  process.exit(2);
}

async function bundle(file) {
  const entry = `
    import ${JSON.stringify(join(testsDir, file))};
    import { runAll } from ${JSON.stringify(join(testsDir, "harness.ts"))};
    runAll();`;

  const result = await build({
    stdin: { contents: entry, resolveDir: testsDir, loader: "ts" },
    bundle: true,
    write: false,
    format: "iife",
    target: "es2020",
    sourcemap: "inline",
    logLevel: "silent",
    alias: {
      "pixi.js": join(testsDir, "mocks", "pixi.ts"),
      howler: join(testsDir, "mocks", "howler.ts"),
    },
  });

  return result.outputFiles[0].text;
}

function serve(getBundle) {
  return createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");

    if (pathname === "/" || pathname === "/index.html") {
      response.writeHead(200, { "Content-Type": MIME[".html"] });
      return response.end(PAGE);
    }

    if (pathname === "/bundle.js") {
      response.writeHead(200, { "Content-Type": MIME[".js"] });
      return response.end(getBundle());
    }

    // Static files come from public/ only (no path traversal).
    const file = resolve(publicDir, "." + decodeURIComponent(pathname));
    if (!file.startsWith(publicDir + sep) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404);
      return response.end("Not found");
    }

    response.writeHead(200, { "Content-Type": MIME[extname(file)] ?? "application/octet-stream" });
    response.end(readFileSync(file));
  });
}

async function launchBrowser() {
  try {
    return await chromium.launch();
  } catch {
    try {
      return await chromium.launch({ channel: "chrome" });
    } catch {
      console.error(
        "Could not start a browser.\n" +
          "Run `npx playwright install chromium` (or install Google Chrome) and try again."
      );
      process.exit(2);
    }
  }
}

let current = "";
const server = serve(() => current);
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await launchBrowser();
let passed = 0;
let failed = 0;
const started = Date.now();

for (const file of files) {
  console.log(`\n${file}`);

  try {
    current = await bundle(file);
  } catch (error) {
    failed++;
    console.log(`  ✗ could not build: ${error.errors?.[0]?.text ?? error.message}`);
    continue;
  }

  const context = await browser.newContext({ locale: "en-US" }); // the UI language depends on it
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto(base);

  let results;
  try {
    await page.waitForFunction(() => window.__done === true, null, { timeout: 120000 });
    results = await page.evaluate(() => window.__results);
  } catch {
    failed++;
    console.log(`  ✗ the tests did not finish${pageErrors.length ? `: ${pageErrors[0]}` : ""}`);
    await context.close();
    continue;
  }

  let suite = "";
  for (const result of results) {
    if (result.suite !== suite) {
      suite = result.suite;
      console.log(`  ${suite}`);
    }
    if (result.ok) {
      passed++;
      console.log(`    ✓ ${result.name} (${result.ms} ms)`);
    } else {
      failed++;
      console.log(`    ✗ ${result.name}\n        ${result.error}`);
    }
  }

  for (const message of pageErrors) {
    failed++;
    console.log(`  ✗ uncaught error in the page: ${message}`);
  }

  await context.close();
}

await browser.close();
server.close();

const seconds = ((Date.now() - started) / 1000).toFixed(1);
console.log(`\n${passed} passed, ${failed} failed (${seconds} s)`);
process.exit(failed === 0 ? 0 : 1);

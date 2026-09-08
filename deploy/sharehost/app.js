"use strict";

if (typeof PhusionPassenger !== "undefined") {
  PhusionPassenger.configure({ autoInstall: false });
}

const fs = require("fs");
const http = require("http");
const path = require("path");

process.chdir(__dirname);
process.env.NODE_ENV = process.env.NODE_ENV || "production";
process.env.NEXT_TELEMETRY_DISABLED = "1";
if (!process.env.TRUST_PROXY) {
  process.env.TRUST_PROXY = "true";
}
if (!process.env.HOSTNAME) {
  process.env.HOSTNAME = "127.0.0.1";
}
if (!process.env.NEXT_PUBLIC_BASE_PATH) {
  process.env.NEXT_PUBLIC_BASE_PATH = "/webapp";
}
if (!process.env.NEXT_PUBLIC_SITE_URL) {
  process.env.NEXT_PUBLIC_SITE_URL = "http://ktdevelop.com/webapp";
}

const basePath = String(process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");

function applyBasePath(req) {
  if (!basePath) {
    return;
  }
  const url = req.url || "/";
  if (url === basePath || url.startsWith(`${basePath}/`) || url.startsWith(`${basePath}?`)) {
    return;
  }
  req.url = url === "/" ? `${basePath}/` : `${basePath}${url}`;
}

function logError(error) {
  const text = `[ktdevelop] ${new Date().toISOString()} ${error && error.stack ? error.stack : error}\n`;
  try {
    fs.appendFileSync(path.join(__dirname, "passenger-error.log"), text);
  } catch {
    // ignore
  }
  console.error(text);
}

let next;
try {
  next = require("next");
} catch (error) {
  logError(error);
  logError("Cannot find module 'next'. Delete any real node_modules folder, then click Run NPM Install.");
  process.exit(1);
}

const app = next({
  dev: false,
  dir: __dirname,
});
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    const server = http.createServer((req, res) => {
      applyBasePath(req);
      handle(req, res);
    });

    server.on("error", (error) => {
      logError(error);
      process.exit(1);
    });

    if (typeof PhusionPassenger !== "undefined") {
      server.listen("passenger", () => {
        console.log("[ktdevelop] listening on Passenger");
      });
      return;
    }

    const port = Number(process.env.PORT) || 3000;
    const host = process.env.HOSTNAME || "127.0.0.1";
    server.listen(port, host, () => {
      console.log(`[ktdevelop] listening on ${host}:${port}`);
    });
  })
  .catch((error) => {
    logError(error);
    process.exit(1);
  });

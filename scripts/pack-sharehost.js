#!/usr/bin/env node
"use strict";

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const outDir = path.join(root, "dist", "sharehost");
const zipPath = path.join(root, "dist", "ktdevelop-sharehost.zip");

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function exists(filePath) {
  return fs.existsSync(filePath);
}

function copyDir(src, dest) {
  fs.cpSync(src, dest, { recursive: true });
}

function copyNextBuild(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === "cache" || entry.name === "standalone") {
      continue;
    }
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(from, to);
    } else {
      fs.copyFileSync(from, to);
    }
  }
}

function stripSecrets(dir) {
  for (const name of [
    ".env",
    ".env.local",
    ".env.development",
    ".env.production",
    ".env.development.local",
    ".env.production.local",
    ".setup-complete",
    "node_modules",
  ]) {
    fs.rmSync(path.join(dir, name), { recursive: true, force: true });
  }
}

function assertNoNodeModules(dir) {
  if (exists(path.join(dir, "node_modules"))) {
    console.error("Pack still contains node_modules. CloudLinux Node.js Selector cannot use this zip.");
    process.exit(1);
  }
}

function writeProductionPackageJson() {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const productionPackage = {
    name: pkg.name,
    version: pkg.version,
    private: true,
    engines: pkg.engines,
    scripts: {
      start: "node index.js",
    },
    dependencies: {
      bcryptjs: "3.0.3",
      mysql2: "3.24.3",
      next: "15.5.29",
      "next-intl": "4.14.2",
      nodemailer: "10.6.2",
      react: "19.2.8",
      qrcode: "1.5.4",
      "react-dom": "19.2.8",
    },
    // next pins a vulnerable postcss; keep the host install patched too.
    overrides: pkg.overrides,
  };
  fs.writeFileSync(path.join(outDir, "package.json"), `${JSON.stringify(productionPackage, null, 2)}\n`);
}

function makeZip(fromDir, toFile) {
  fs.rmSync(toFile, { force: true });
  const py = spawnSync(
    "python3",
    [
      "-c",
      "import os, sys, zipfile\nroot, dest = sys.argv[1], sys.argv[2]\nwith zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED) as zf:\n    for current, dirs, files in os.walk(root):\n        dirs[:] = [d for d in dirs if d != 'node_modules']\n        for name in files:\n            if name == 'node_modules':\n                continue\n            full = os.path.join(current, name)\n            zf.write(full, os.path.relpath(full, root))\n",
      fromDir,
      toFile,
    ],
    { stdio: "inherit" }
  );
  if (py.status !== 0) {
    console.error("Failed to create zip with python3.");
    process.exit(py.status || 1);
  }
}

const skipBuild = process.env.PACK_SKIP_BUILD === "1";
if (process.env.NEXT_PUBLIC_BASE_PATH === undefined) {
  process.env.NEXT_PUBLIC_BASE_PATH = "";
}
if (!process.env.NEXT_PUBLIC_SITE_URL) {
  process.env.NEXT_PUBLIC_SITE_URL = "http://ktdevelop.com";
}
if (!skipBuild) {
  console.log(`Building Next.js production bundle with basePath=${process.env.NEXT_PUBLIC_BASE_PATH || "(root)"} ...`);
  run("npm", ["run", "build"]);
} else {
  console.warn("PACK_SKIP_BUILD=1: using existing .next. It must already be built with the same NEXT_PUBLIC_BASE_PATH.");
}

const nextDir = path.join(root, ".next");
if (!exists(nextDir)) {
  console.error("Missing .next. Run npm run build first.");
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

copyNextBuild(nextDir, path.join(outDir, ".next"));
copyDir(path.join(root, "public"), path.join(outDir, "public"));
copyDir(path.join(root, "messages"), path.join(outDir, "messages"));
fs.mkdirSync(path.join(outDir, "src"), { recursive: true });
fs.copyFileSync(path.join(root, "deploy", "sharehost", "i18n.js"), path.join(outDir, "src", "i18n.js"));
fs.copyFileSync(path.join(root, "deploy", "sharehost", "next.config.js"), path.join(outDir, "next.config.js"));
writeProductionPackageJson();
fs.mkdirSync(path.join(outDir, "public", "uploads"), { recursive: true });

fs.copyFileSync(path.join(root, "deploy", "sharehost", "app.js"), path.join(outDir, "app.js"));
fs.copyFileSync(path.join(root, "deploy", "sharehost", "index.js"), path.join(outDir, "index.js"));
fs.copyFileSync(path.join(root, "deploy", "sharehost", ".npmrc"), path.join(outDir, ".npmrc"));
fs.copyFileSync(path.join(root, "deploy", "sharehost", "protect.htaccess"), path.join(outDir, ".htaccess"));
fs.copyFileSync(path.join(root, "deploy", "sharehost", "DEPLOY-TH.md"), path.join(outDir, "DEPLOY-TH.md"));
fs.copyFileSync(path.join(root, "deploy", "sharehost", "cpanel-env.txt"), path.join(outDir, "cpanel-env.txt"));
fs.copyFileSync(path.join(root, "deploy", "sharehost", "public_html.htaccess.example"), path.join(outDir, "public_html.htaccess.example"));
fs.copyFileSync(path.join(root, ".env.example"), path.join(outDir, ".env.example"));
fs.mkdirSync(path.join(outDir, "scripts"), { recursive: true });
fs.copyFileSync(path.join(root, "scripts", "admin-reset-2fa.js"), path.join(outDir, "scripts", "admin-reset-2fa.js"));
stripSecrets(outDir);
assertNoNodeModules(outDir);

const startCheck = spawnSync(process.execPath, ["--check", path.join(outDir, "app.js")], { stdio: "inherit" });
if (startCheck.status !== 0) {
  process.exit(startCheck.status || 1);
}

makeZip(outDir, zipPath);
console.log(`Sharehost package: ${zipPath}`);
console.log(`Unpacked folder: ${outDir}`);
console.log("Zip has no node_modules. After extract, click Run NPM Install in CloudLinux Node.js Selector.");

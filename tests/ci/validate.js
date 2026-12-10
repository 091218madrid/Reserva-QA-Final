const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.join(__dirname, "..", "..");
const files = [];

function collectJavaScript(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      collectJavaScript(entryPath);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(entryPath);
    }
  }
}

for (const directory of ["src", "tests"]) {
  collectJavaScript(path.join(root, directory));
}
files.push(path.join(root, "playwright.config.js"));
files.sort();

let hasErrors = false;
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], {
    cwd: root,
    encoding: "utf8"
  });
  if (result.error) {
    console.error(`No se pudo validar ${path.relative(root, file)}: ${result.error.message}`);
    hasErrors = true;
  } else if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout);
    hasErrors = true;
  }
}

if (hasErrors) {
  process.exitCode = 1;
} else {
  console.log(`Sintaxis JavaScript válida: ${files.length} archivos.`);
}

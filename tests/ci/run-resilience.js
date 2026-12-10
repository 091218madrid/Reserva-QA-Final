const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..", "..");
const evidenceDirectory = process.env.QA_EVIDENCE_ROOT
  ? path.resolve(root, process.env.QA_EVIDENCE_ROOT, "resilience")
  : path.join(root, "qa-deliverables", "07-resilience", "local");

fs.mkdirSync(evidenceDirectory, { recursive: true });

const jestCli = path.join(root, "node_modules", "jest", "bin", "jest.js");
const result = spawnSync(process.execPath, [
  jestCli,
  "--runInBand",
  "tests/resilience",
  "--json",
  `--outputFile=${path.join(evidenceDirectory, "jest-results.json")}`
], {
  cwd: root,
  env: { ...process.env, QA_RESILIENCE_EVIDENCE_DIR: evidenceDirectory },
  stdio: "inherit"
});

if (result.error) {
  console.error(`No se pudo iniciar Jest para resiliencia: ${result.error.message}`);
  process.exitCode = 1;
} else if (result.status === null) {
  console.error(`Jest de resiliencia terminó por señal ${result.signal || "desconocida"}.`);
  process.exitCode = 1;
} else {
  process.exitCode = result.status;
}

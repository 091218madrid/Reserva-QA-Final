const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.join(__dirname, "..", "..");
const outputDirectory = process.env.QA_EVIDENCE_ROOT
  ? path.resolve(root, process.env.QA_EVIDENCE_ROOT, "integration")
  : path.join(root, "qa-deliverables", "02-integration");

fs.mkdirSync(outputDirectory, { recursive: true });

const jestCli = path.join(root, "node_modules", "jest", "bin", "jest.js");
const result = spawnSync(process.execPath, [
  jestCli,
  "--runInBand",
  "tests/integration",
  "--json",
  `--outputFile=${path.join(outputDirectory, "jest-results.json")}`
], {
  cwd: root,
  stdio: "inherit"
});

if (result.error) {
  console.error(`No se pudo iniciar Jest: ${result.error.message}`);
  process.exitCode = 1;
} else if (result.status === null) {
  console.error(`Jest terminó por señal ${result.signal || "desconocida"}.`);
  process.exitCode = 1;
} else {
  process.exitCode = result.status;
}

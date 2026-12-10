const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.join(__dirname, "..", "..");
const outputDirectory = process.env.QA_EVIDENCE_ROOT
  ? path.resolve(root, process.env.QA_EVIDENCE_ROOT, "contracts")
  : path.join(root, "qa-deliverables", "03-contract");
const resultFile = path.join(outputDirectory, "consumer-results.txt");

fs.mkdirSync(outputDirectory, { recursive: true });

const result = spawnSync(process.execPath, [
  "--test",
  "--test-reporter=spec",
  `--test-reporter-destination=${resultFile}`,
  "--test-reporter=spec",
  "--test-reporter-destination=stdout",
  "tests/contract/consumer.pact.test.js"
], {
  cwd: root,
  stdio: "inherit"
});

if (result.error) {
  console.error(`No se pudo iniciar la suite Pact consumer: ${result.error.message}`);
  process.exitCode = 1;
} else if (result.status === null) {
  console.error(`Pact consumer terminó por señal ${result.signal || "desconocida"}.`);
  process.exitCode = 1;
} else {
  process.exitCode = result.status;
}

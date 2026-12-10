const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.join(__dirname, "..", "..");
const OUTPUT_DIR = process.env.QA_EVIDENCE_ROOT
  ? path.join(path.resolve(ROOT, process.env.QA_EVIDENCE_ROOT), "performance")
  : path.join(ROOT, "qa-deliverables", "05-performance");
const INVENTORY_PORT = 4601;
const BOOKING_PORT = 4602;
const GATEWAY_PORT = 4600;
const INVENTORY_URL = `http://127.0.0.1:${INVENTORY_PORT}`;
const BOOKING_URL = `http://127.0.0.1:${BOOKING_PORT}`;
const GATEWAY_URL = `http://127.0.0.1:${GATEWAY_PORT}`;
const scenarioScripts = {
  smoke: "smoke.js",
  load: "load.js",
  stress: "stress.js",
  spike: "spike.js"
};
const children = [];

function startService(file, env) {
  const child = spawn(process.execPath, [path.join(ROOT, "src", file)], {
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.output = "";
  child.stdout.on("data", chunk => { child.output += chunk.toString(); });
  child.stderr.on("data", chunk => { child.output += chunk.toString(); });
  children.push(child);
  return child;
}

async function waitFor(url, child) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Proceso terminó antes de responder ${url}:\n${child.output}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch (_error) {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Timeout esperando ${url}:\n${child.output}`);
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise(resolve => {
    const timeout = setTimeout(() => {
      if (child.exitCode === null) child.kill("SIGKILL");
      resolve();
    }, 5000);
    child.once("exit", () => {
      clearTimeout(timeout);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

async function startServices() {
  const inventory = startService("inventory.js", {
    INVENTORY_PORT: String(INVENTORY_PORT)
  });
  await waitFor(`${INVENTORY_URL}/health`, inventory);

  const booking = startService("booking.js", {
    BOOKING_PORT: String(BOOKING_PORT),
    INVENTORY_URL
  });
  await waitFor(`${BOOKING_URL}/health`, booking);

  const gateway = startService("gateway.js", {
    PORT: String(GATEWAY_PORT),
    INVENTORY_URL,
    BOOKING_URL
  });
  await waitFor(`${GATEWAY_URL}/api/health`, gateway);
  return { inventory, booking, gateway };
}

async function main() {
  const scenario = process.argv[2];
  if (!scenarioScripts[scenario]) {
    throw new Error(`Escenario inválido. Use uno de: ${Object.keys(scenarioScripts).join(", ")}`);
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const services = await startServices();
  const summaryPath = path.join(OUTPUT_DIR, `${scenario}-summary.json`);
  const consolePath = path.join(OUTPUT_DIR, `${scenario}-console.txt`);
  const scriptPath = path.join(__dirname, scenarioScripts[scenario]);
  const k6 = spawn(process.env.K6_BIN || "k6", [
    "run",
    `--summary-export=${summaryPath}`,
    scriptPath
  ], {
    cwd: ROOT,
    env: {
      ...process.env,
      GATEWAY_URL,
      THINK_TIME_SECONDS: process.env.THINK_TIME_SECONDS || "1"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  let consoleOutput = "";
  k6.stdout.on("data", chunk => {
    const text = chunk.toString();
    consoleOutput += text;
    process.stdout.write(text);
  });
  k6.stderr.on("data", chunk => {
    const text = chunk.toString();
    consoleOutput += text;
    process.stderr.write(text);
  });

  const result = await new Promise((resolve, reject) => {
    k6.once("error", reject);
    k6.once("close", (code, signal) => resolve({ code, signal }));
  });
  fs.writeFileSync(consolePath, consoleOutput, "utf8");

  if (result.code !== 0) {
    throw new Error(`k6 ${scenario} terminó con código ${result.code} (signal ${result.signal || "none"})`);
  }
  if (!fs.existsSync(summaryPath)) {
    throw new Error(`k6 no generó el summary JSON esperado: ${summaryPath}`);
  }

  console.log(`Evidencia JSON: ${path.relative(ROOT, summaryPath)}`);
  console.log(`Resumen de consola: ${path.relative(ROOT, consolePath)}`);

  await Promise.all([services.gateway, services.booking, services.inventory].map(stopChild));
}

main().catch(async error => {
  console.error(error);
  await Promise.all(children.slice().reverse().map(stopChild));
  process.exitCode = 1;
});

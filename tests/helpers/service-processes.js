const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.join(__dirname, "..", "..");

function startService(fileName, env) {
  const child = spawn(process.execPath, [path.join(ROOT, "src", fileName)], {
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.output = "";
  child.stdout.on("data", chunk => { child.output += chunk.toString(); });
  child.stderr.on("data", chunk => { child.output += chunk.toString(); });
  return child;
}

async function stopService(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;

  const exited = new Promise((resolve, reject) => {
    child.once("exit", resolve);
    child.once("error", reject);
  });
  child.kill("SIGTERM");

  let timeout;
  const stoppedGracefully = await Promise.race([
    exited.then(() => true),
    new Promise(resolve => {
      timeout = setTimeout(() => resolve(false), 3000);
    })
  ]);
  clearTimeout(timeout);

  if (!stoppedGracefully) {
    child.kill("SIGKILL");
    await exited;
  }
}

async function waitForService(url, child, timeoutMs = 10000) {
  const healthUrl = url.endsWith("/health") ? url : `${url}/health`;
  const deadline = Date.now() + timeoutMs;
  let lastError;

  while (Date.now() < deadline) {
    if (child && (child.exitCode !== null || child.signalCode !== null)) {
      throw new Error(`El servicio terminó antes de responder ${healthUrl}:\n${child.output}`);
    }

    try {
      const response = await fetch(healthUrl);
      if (response.ok) return;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    await new Promise(resolve => setTimeout(resolve, 50));
  }

  throw new Error(
    `Servicio no disponible: ${healthUrl}. Último error: ${lastError ? lastError.message : "sin respuesta"}\n${child ? child.output : ""}`
  );
}

module.exports = { startService, stopService, waitForService };

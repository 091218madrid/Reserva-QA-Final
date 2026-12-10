const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.join(__dirname, "..", "..", "..");
const INVENTORY_PORT = 4501;
const BOOKING_PORT = 4502;
const GATEWAY_PORT = 4500;
const INVENTORY_URL = `http://127.0.0.1:${INVENTORY_PORT}`;
const BOOKING_URL = `http://127.0.0.1:${BOOKING_PORT}`;
const GATEWAY_URL = `http://127.0.0.1:${GATEWAY_PORT}`;

function launch(file, env) {
  const child = spawn(process.execPath, [path.join(ROOT, "src", file)], {
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let output = "";
  child.stdout.on("data", chunk => { output += chunk.toString(); });
  child.stderr.on("data", chunk => { output += chunk.toString(); });
  child.diagnosticOutput = () => output;
  return child;
}

async function waitForService(url, child) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`El servicio terminó antes de responder ${url}:\n${child.diagnosticOutput()}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch (_error) {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error(`Timeout esperando el servicio ${url}:\n${child.diagnosticOutput()}`);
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
  const children = [];
  try {
    const inventory = launch("inventory.js", { INVENTORY_PORT: String(INVENTORY_PORT) });
    children.push(inventory);
    await waitForService(`${INVENTORY_URL}/health`, inventory);

    const booking = launch("booking.js", {
      BOOKING_PORT: String(BOOKING_PORT),
      INVENTORY_URL
    });
    children.push(booking);
    await waitForService(`${BOOKING_URL}/health`, booking);

    const gateway = launch("gateway.js", {
      PORT: String(GATEWAY_PORT),
      INVENTORY_URL,
      BOOKING_URL
    });
    children.push(gateway);
    await waitForService(`${GATEWAY_URL}/api/health`, gateway);
  } catch (error) {
    await Promise.all(children.reverse().map(stopChild));
    throw error;
  }

  return {
    async stop() {
      await Promise.all(children.slice().reverse().map(stopChild));
    }
  };
}

module.exports = { startServices };

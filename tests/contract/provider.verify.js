const express = require("express");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { Verifier } = require("@pact-foundation/pact");
const { createInitialRooms, createInventoryApp } = require("../../src/inventory");

const ROOT = path.join(__dirname, "..", "..");
const contractEvidenceDirectory = process.env.QA_EVIDENCE_ROOT
  ? path.resolve(ROOT, process.env.QA_EVIDENCE_ROOT, "contracts")
  : path.join(ROOT, "qa-deliverables", "03-contract");
const pactFile = path.join(contractEvidenceDirectory, "pacts", "Booking API-Inventory API.json");
const INVENTORY_PORT = 4301;
const STATE_PORT = 4302;
const INVENTORY_URL = `http://127.0.0.1:${INVENTORY_PORT}`;
const stateApp = express();
stateApp.use(express.json());

const providerRooms = createInitialRooms();
const inventoryApp = createInventoryApp(providerRooms);
let inventoryServer;

function listen(app, port) {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, "127.0.0.1", () => resolve(server));
    server.once("error", reject);
  });
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close(error => {
      if (error) reject(error);
      else resolve();
    });
  });
}

async function stopInventory() {
  if (!inventoryServer) return;
  const server = inventoryServer;
  inventoryServer = undefined;
  await closeServer(server);
}

async function waitForInventory() {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${INVENTORY_URL}/health`);
      if (response.ok) return;
    } catch (_error) {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error(`Inventory API no disponible en ${INVENTORY_URL}`);
}

async function resetInventory() {
  providerRooms.splice(0, providerRooms.length, ...createInitialRooms());
  await waitForInventory();
}

stateApp.post("/_pact/provider-state", async (req, res, next) => {
  try {
    const { action, state } = req.body;
    if (action !== "setup" && action !== "teardown") {
      return res.status(400).json({ error: "Unsupported provider state action" });
    }

    await resetInventory();
    if (action === "setup") {
      if (state === "R102 deja de estar disponible antes de reservar") {
        const result = await fetch(`${INVENTORY_URL}/rooms/R102/reserve`, { method: "POST" });
        if (result.status !== 200) {
          throw new Error(`No se pudo preparar R102 para conflicto: HTTP ${result.status}`);
        }
      } else if (state === "R101 desaparece después de consultar disponibilidad") {
        const roomIndex = providerRooms.findIndex(room => room.id === "R101");
        if (roomIndex === -1) {
          throw new Error("No se pudo preparar el estado de R101 ausente para la reserva");
        }
        providerRooms.splice(roomIndex, 1);
      }
    }
    res.status(200).json({});
  } catch (error) {
    next(error);
  }
});

function verifierOptions(pactUrls) {
  return {
    provider: "Inventory API",
    providerBaseUrl: INVENTORY_URL,
    providerStatesSetupUrl: `http://127.0.0.1:${STATE_PORT}/_pact/provider-state`,
    providerStatesSetupTeardown: true,
    pactUrls,
    logLevel: "error",
    timeout: 30000,
    failIfNoPactsFound: true
  };
}

async function verifyProvider(pactUrls) {
  return new Verifier(verifierOptions(pactUrls)).verifyProvider();
}

async function runNegativeCompatibilityCheck() {
  const pact = JSON.parse(fs.readFileSync(pactFile, "utf8"));
  const reservation = pact.interactions.find(interaction =>
    interaction.description === "reserva R101 disponible"
  );
  if (!reservation || reservation.response.status !== 200) {
    throw new Error("No se encontró la interacción HTTP 200 esperada para la comprobación negativa");
  }
  reservation.response.status = 201;
  const tempFile = path.join(os.tmpdir(), `reserva360-pact-negative-${process.pid}.json`);
  fs.writeFileSync(tempFile, JSON.stringify(pact, null, 2));
  try {
    await verifyProvider([tempFile]);
    throw new Error("Pact no detectó el status incompatible de la comprobación negativa");
  } catch (error) {
    if (error.message.includes("no detectó")) throw error;
    let verification;
    try {
      verification = JSON.parse(error.message);
    } catch (_parseError) {
      throw new Error(`La verificación negativa falló por una causa inesperada: ${error.message}`);
    }
    const mismatch = verification.errors?.[0]?.mismatch?.mismatches?.[0];
    if (mismatch?.expected !== 201 || mismatch?.actual !== 200 || mismatch?.type !== "StatusMismatch") {
      throw new Error(`Pact falló, pero no por el status alterado: ${error.message}`);
    }
    return `PASS: Pact detectó incompatibilidad controlada (esperado ${mismatch.expected}, proveedor ${mismatch.actual})`;
  } finally {
    fs.rmSync(tempFile, { force: true });
  }
}

async function main() {
  const stateServer = await listen(stateApp, STATE_PORT);
  try {
    inventoryServer = await listen(inventoryApp, INVENTORY_PORT);
    await waitForInventory();
    const verification = JSON.parse(await verifyProvider([pactFile]));
    if (!verification.result || verification.errors.length !== 0) {
      throw new Error("Provider verification falló: " + JSON.stringify(verification.errors));
    }
    const providerSummary = `PASS: ${verification.interactionResults.length} interacciones verificadas contra Inventory API real`;
    console.log(providerSummary);
    const negativeResult = await runNegativeCompatibilityCheck();
    console.log(negativeResult);
    fs.writeFileSync(
      path.join(contractEvidenceDirectory, "provider-verification.txt"),
      `${providerSummary}\n${negativeResult}\n`,
      "utf8"
    );
  } finally {
    try {
      await closeServer(stateServer);
    } finally {
      await stopInventory();
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

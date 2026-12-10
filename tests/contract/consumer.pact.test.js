const path = require("path");
const { spawn } = require("child_process");
const request = require("supertest");
const assert = require("node:assert/strict");
const { afterEach, describe, it } = require("node:test");
const { PactV3, MatchersV3 } = require("@pact-foundation/pact");

const ROOT = path.join(__dirname, "..", "..");
const contractEvidenceDirectory = process.env.QA_EVIDENCE_ROOT
  ? path.resolve(ROOT, process.env.QA_EVIDENCE_ROOT, "contracts")
  : path.join(ROOT, "qa-deliverables", "03-contract");
const pactDirectory = path.join(contractEvidenceDirectory, "pacts");
const BOOKING_PORT = 4202;
const BOOKING_URL = `http://127.0.0.1:${BOOKING_PORT}`;
const { datetime } = MatchersV3;

let bookingProcess;

function startBooking(inventoryUrl) {
  return spawn(process.execPath, [path.join(__dirname, "..", "..", "src", "booking.js")], {
    env: {
      ...process.env,
      BOOKING_PORT: String(BOOKING_PORT),
      INVENTORY_URL: inventoryUrl
    },
    stdio: "ignore"
  });
}

async function stopBooking() {
  if (!bookingProcess || bookingProcess.exitCode !== null) return;
  await new Promise(resolve => {
    const timeout = setTimeout(() => {
      if (bookingProcess.exitCode === null) bookingProcess.kill("SIGKILL");
      resolve();
    }, 3000);
    bookingProcess.once("exit", () => {
      clearTimeout(timeout);
      resolve();
    });
    bookingProcess.kill("SIGTERM");
  });
}

async function waitForBooking() {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BOOKING_URL}/health`);
      if (response.ok) return;
    } catch (_error) {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error(`Booking API no disponible en ${BOOKING_URL}`);
}

function pact() {
  return new PactV3({
    consumer: "Booking API",
    provider: "Inventory API",
    dir: pactDirectory,
    spec: 4,
    logLevel: "error"
  });
}

function availabilityInteraction(roomId, available, state) {
  return {
    states: [{ description: state }],
    uponReceiving: `consulta disponibilidad de ${roomId}`,
    withRequest: {
      method: "GET",
      path: `/rooms/${roomId}/availability`
    },
    willRespondWith: {
      status: 200,
      headers: { "content-type": "application/json" },
      body: {
        roomId,
        available,
        checkedAt: datetime("yyyy-MM-dd'T'HH:mm:ss.SSSXXX", "2026-12-09T12:00:00.000Z")
      }
    }
  };
}

function reserveInteraction(roomId, status, body, state, description) {
  return {
    states: [{ description: state }],
    uponReceiving: description,
    withRequest: {
      method: "POST",
      path: `/rooms/${roomId}/reserve`
    },
    willRespondWith: {
      status,
      headers: { "content-type": "application/json" },
      body
    }
  };
}

async function runThroughBooking(contract, roomId, assertResponse) {
  await contract.executeTest(async mockServer => {
    bookingProcess = startBooking(mockServer.url);
    await waitForBooking();
    try {
      const response = await request(BOOKING_URL).post("/bookings").send({
        customerName: "Contrato Sintético",
        roomId,
        nights: 2
      });
      await assertResponse(response);
    } finally {
      await stopBooking();
      bookingProcess = undefined;
    }
  });
}

const reserveSuccess = roomId => ({
  roomId,
  reserved: true,
  status: "HELD"
});

const roomUnavailable = {
  error: {
    code: "ROOM_UNAVAILABLE",
    message: "La habitación no está disponible"
  }
};

const roomNotFound = {
  error: {
    code: "ROOM_NOT_FOUND",
    message: "Habitación no encontrada"
  }
};

describe("Pact consumer contract - Booking API contra Inventory API", () => {
  afterEach(async () => {
    await stopBooking();
  });

  it("CTR-01: consulta exitosa de disponibilidad HTTP 200", { timeout: 30000 }, async () => {
    const contract = pact()
      .addInteraction(availabilityInteraction("R101", true, "R101 está disponible"))
      .addInteraction(reserveInteraction(
        "R101",
        200,
        reserveSuccess("R101"),
        "R101 está disponible para reserva",
        "reserva R101 disponible"
      ));

    await runThroughBooking(contract, "R101", response => {
      assert.equal(response.status, 201);
      assert.equal(response.body.data.roomId, "R101");
      assert.equal(response.body.data.status, "CONFIRMED");
    });
  });

  it("CTR-02: habitación inexistente HTTP 404", { timeout: 30000 }, async () => {
    const contract = pact().addInteraction({
      states: [{ description: "la habitación CONTRACT-MISSING no existe" }],
      uponReceiving: "consulta disponibilidad de una habitación inexistente",
      withRequest: {
        method: "GET",
        path: "/rooms/CONTRACT-MISSING/availability"
      },
      willRespondWith: {
        status: 404,
        headers: { "content-type": "application/json" },
        body: roomNotFound
      }
    });

    await runThroughBooking(contract, "CONTRACT-MISSING", response => {
      assert.equal(response.status, 404);
      assert.deepStrictEqual(response.body, roomNotFound);
    });
  });

  it("CTR-03: conflicto al reservar HTTP 409", { timeout: 30000 }, async () => {
    const contract = pact()
      .addInteraction(availabilityInteraction("R102", true, "R102 está disponible"))
      .addInteraction(reserveInteraction(
        "R102",
        409,
        roomUnavailable,
        "R102 deja de estar disponible antes de reservar",
        "reserva R102 en conflicto"
      ));

    await runThroughBooking(contract, "R102", response => {
      assert.equal(response.status, 409);
      assert.deepStrictEqual(response.body, roomUnavailable);
    });
  });

  it("CTR-04: reserva de inventario exitosa HTTP 200", { timeout: 30000 }, async () => {
    const contract = pact()
      .addInteraction(availabilityInteraction("R102", true, "R102 está disponible"))
      .addInteraction(reserveInteraction(
        "R102",
        200,
        reserveSuccess("R102"),
        "R102 está disponible para reserva",
        "reserva R102 disponible"
      ));

    await runThroughBooking(contract, "R102", response => {
      assert.equal(response.status, 201);
      assert.equal(response.body.data.roomId, "R102");
      assert.equal(response.body.data.status, "CONFIRMED");
    });
  });

  it("CTR-05: el consumidor recibe y valida el error estructurado del proveedor", { timeout: 30000 }, async () => {
    const contract = pact()
      .addInteraction(availabilityInteraction("R101", true, "R101 está disponible"))
      .addInteraction(reserveInteraction(
        "R101",
        404,
        roomNotFound,
        "R101 desaparece después de consultar disponibilidad",
        "reserva R101 después de que desaparece del inventario"
      ));

    await runThroughBooking(contract, "R101", async response => {
      assert.equal(response.status, 404);
      assert.deepStrictEqual(response.body, roomNotFound);
      const bookings = await request(BOOKING_URL).get("/bookings");
      assert.equal(bookings.status, 200);
      assert.deepStrictEqual(bookings.body.data, []);
    });
  });
});

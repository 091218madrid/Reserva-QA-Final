const fs = require("node:fs/promises");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const request = require("supertest");
const { startService, stopService, waitForService } = require("../helpers/service-processes");

const INVENTORY_PORT = 4701;
const BOOKING_PORT = 4702;
const INVENTORY_URL = `http://127.0.0.1:${INVENTORY_PORT}`;
const BOOKING_URL = `http://127.0.0.1:${BOOKING_PORT}`;
const EVIDENCE_DIRECTORY = process.env.QA_RESILIENCE_EVIDENCE_DIR ||
  path.join(__dirname, "..", "..", "qa-deliverables", "07-resilience", "local");

let inventoryProcess;
let bookingProcess;
let outageStartedAt;
let bookingPidBeforeOutage;

const observations = {
  scenarios: ["RES-01", "RES-02", "RES-03", "RES-04", "RES-05"],
  startedAt: null,
  completedAt: null,
  environment: { inventoryUrl: INVENTORY_URL, bookingUrl: BOOKING_URL },
  baseline: null,
  outage: null,
  recovery: null,
  postRecovery: null,
  findings: []
};

describe("Reserva360 - resiliencia y recuperación de Inventory API", () => {
  jest.setTimeout(30000);

  beforeAll(async () => {
    observations.startedAt = new Date().toISOString();
    inventoryProcess = startService("inventory.js", { INVENTORY_PORT: String(INVENTORY_PORT) });
    await waitForService(INVENTORY_URL, inventoryProcess);
    bookingProcess = startService("booking.js", {
      BOOKING_PORT: String(BOOKING_PORT),
      INVENTORY_URL
    });
    await waitForService(BOOKING_URL, bookingProcess);
    bookingPidBeforeOutage = bookingProcess.pid;
  });

  afterAll(async () => {
    const cleanupErrors = [];
    for (const child of [bookingProcess, inventoryProcess]) {
      try {
        await stopService(child);
      } catch (error) {
        cleanupErrors.push(error);
      }
    }

    observations.completedAt = new Date().toISOString();
    await fs.mkdir(EVIDENCE_DIRECTORY, { recursive: true });
    await fs.writeFile(
      path.join(EVIDENCE_DIRECTORY, "resilience-observations.json"),
      `${JSON.stringify(observations, null, 2)}\n`
    );

    if (cleanupErrors.length > 0) {
      throw new AggregateError(cleanupErrors, "No se pudieron detener todos los servicios de resiliencia.");
    }
  });

  test("RES-01: Booking e Inventory funcionan antes de la interrupción", async () => {
    const inventoryHealth = await request(INVENTORY_URL).get("/health");
    const bookingHealth = await request(BOOKING_URL).get("/health");
    const roomBefore = await request(INVENTORY_URL).get("/rooms/R101");
    const bookingsBefore = await request(BOOKING_URL).get("/bookings");

    expect(inventoryHealth.status).toBe(200);
    expect(bookingHealth.status).toBe(200);
    expect(roomBefore.status).toBe(200);
    expect(roomBefore.body.data.available).toBe(true);
    expect(bookingsBefore.status).toBe(200);
    expect(bookingsBefore.body.data).toHaveLength(0);

    const reservation = await request(BOOKING_URL).post("/bookings").send({
      customerName: "Resiliencia Baseline",
      roomId: "R101",
      nights: 1
    });
    const roomAfter = await request(INVENTORY_URL).get("/rooms/R101");
    const bookingsAfter = await request(BOOKING_URL).get("/bookings");

    observations.baseline = {
      inventoryHealthStatus: inventoryHealth.status,
      bookingHealthStatus: bookingHealth.status,
      bookingStatus: reservation.status,
      bookingCount: bookingsAfter.body.data.length,
      roomR101AvailableAfterBooking: roomAfter.body.data.available
    };

    expect(reservation.status).toBe(201);
    expect(reservation.body.data.status).toBe("CONFIRMED");
    expect(roomAfter.body.data.available).toBe(false);
    expect(bookingsAfter.body.data).toHaveLength(1);
  });

  test("RES-02: Inventory se detiene mientras Booking permanece activo", async () => {
    outageStartedAt = performance.now();
    const stoppedInventory = inventoryProcess;
    await stopService(stoppedInventory);
    inventoryProcess = null;
    const stopped = stoppedInventory.exitCode !== null || stoppedInventory.signalCode !== null;

    observations.outage = {
      inventoryPid: stoppedInventory.pid,
      inventoryExitCode: stoppedInventory.exitCode,
      inventorySignalCode: stoppedInventory.signalCode,
      bookingPid: bookingProcess.pid,
      bookingProcessAlive: bookingProcess.exitCode === null && bookingProcess.signalCode === null
    };

    expect(stopped).toBe(true);
    expect(bookingProcess.exitCode).toBeNull();
    expect(bookingProcess.pid).toBe(bookingPidBeforeOutage);
  });

  test("RES-03: durante la caída Booking devuelve 503 sin confirmar otra reserva", async () => {
    const bookingsBefore = await request(BOOKING_URL).get("/bookings");
    const response = await request(BOOKING_URL).post("/bookings").send({
      customerName: "Resiliencia Durante Caída",
      roomId: "R102",
      nights: 2
    });
    const bookingsAfter = await request(BOOKING_URL).get("/bookings");

    observations.outage = {
      ...observations.outage,
      bookingResponseStatus: response.status,
      bookingErrorCode: response.body.error && response.body.error.code,
      bookingCountBefore: bookingsBefore.body.data.length,
      bookingCountAfter: bookingsAfter.body.data.length
    };

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("INVENTORY_SERVICE_UNAVAILABLE");
    expect(bookingsAfter.body.data).toEqual(bookingsBefore.body.data);
    expect(bookingsAfter.body.data).toHaveLength(1);
  });

  test("RES-04: Inventory vuelve y Booking reserva sin reiniciarse", async () => {
    const inventoryRestartStartedAt = performance.now();
    inventoryProcess = startService("inventory.js", { INVENTORY_PORT: String(INVENTORY_PORT) });
    await waitForService(INVENTORY_URL, inventoryProcess);
    const inventoryReadyAt = performance.now();
    const readinessMs = Number((inventoryReadyAt - inventoryRestartStartedAt).toFixed(2));
    const outageToReadyMs = Number((inventoryReadyAt - outageStartedAt).toFixed(2));
    const bookingHealth = await request(BOOKING_URL).get("/health");
    const response = await request(BOOKING_URL).post("/bookings").send({
      customerName: "Resiliencia Después de Recuperación",
      roomId: "R102",
      nights: 1
    });

    observations.recovery = {
      inventoryReadinessMs: readinessMs,
      outageToInventoryReadyMs: outageToReadyMs,
      bookingPidBeforeOutage,
      bookingPidAfterRecovery: bookingProcess.pid,
      bookingHealthStatus: bookingHealth.status,
      reservationStatus: response.status
    };

    expect(bookingHealth.status).toBe(200);
    expect(bookingProcess.pid).toBe(bookingPidBeforeOutage);
    expect(response.status).toBe(201);
    expect(response.body.data.status).toBe("CONFIRMED");
  });

  test("RES-05: el inventario se reinicia y expone la pérdida del hold previo", async () => {
    const inventoryR101 = await request(INVENTORY_URL).get("/rooms/R101");
    const inventoryR102 = await request(INVENTORY_URL).get("/rooms/R102");
    const bookings = await request(BOOKING_URL).get("/bookings");
    const previousBooking = bookings.body.data.find(booking => booking.roomId === "R101");
    const recoveredBooking = bookings.body.data.find(booking => booking.roomId === "R102");
    const previousHoldLost = Boolean(previousBooking && inventoryR101.body.data.available);

    observations.postRecovery = {
      bookingCount: bookings.body.data.length,
      r101AvailableAfterInventoryRestart: inventoryR101.body.data.available,
      r102AvailableAfterNewReservation: inventoryR102.body.data.available,
      confirmedR101BookingId: previousBooking && previousBooking.id,
      confirmedR102BookingId: recoveredBooking && recoveredBooking.id,
      previousBookingInventoryMismatch: previousHoldLost
    };

    if (previousHoldLost) {
      observations.findings.push({
        id: "RES-FINDING-01",
        classification: "observed in-memory consistency limitation",
        detail: "Inventory reinicia R101 como disponible mientras Booking conserva su reserva CONFIRMED."
      });
    }

    expect(inventoryR101.status).toBe(200);
    expect(inventoryR102.status).toBe(200);
    expect(bookings.status).toBe(200);
    expect(bookings.body.data).toHaveLength(2);
    expect(previousBooking.status).toBe("CONFIRMED");
    expect(recoveredBooking.status).toBe("CONFIRMED");
    expect(inventoryR101.body.data.available).toBe(true);
    expect(inventoryR102.body.data.available).toBe(false);
    expect(previousHoldLost).toBe(true);
  });
});

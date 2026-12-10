const path = require("path");
const { spawn } = require("child_process");
const request = require("supertest");

const INVENTORY_PORT = 4101;
const BOOKING_PORT = 4102;
const INVENTORY_URL = `http://127.0.0.1:${INVENTORY_PORT}`;
const BOOKING_URL = `http://127.0.0.1:${BOOKING_PORT}`;

let inventoryProcess;
let bookingProcess;

function startService(fileName, env) {
  const child = spawn(process.execPath, [path.join(__dirname, "..", "..", "src", fileName)], {
    env: { ...process.env, ...env },
    stdio: "ignore"
  });
  return child;
}

async function stopService(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise(resolve => {
    const timeout = setTimeout(() => {
      if (child.exitCode === null) child.kill("SIGKILL");
      resolve();
    }, 3000);
    child.once("exit", () => {
      clearTimeout(timeout);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

async function waitForService(url) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/health`);
      if (response.ok) return;
    } catch (_error) {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error(`Servicio no disponible: ${url}`);
}

async function restartServices() {
  await stopService(bookingProcess);
  await stopService(inventoryProcess);
  inventoryProcess = startService("inventory.js", { INVENTORY_PORT: String(INVENTORY_PORT) });
  bookingProcess = startService("booking.js", {
    BOOKING_PORT: String(BOOKING_PORT),
    INVENTORY_URL
  });
  await waitForService(INVENTORY_URL);
  await waitForService(BOOKING_URL);
}

describe("Reserva360 - integración real Booking API / Inventory API", () => {
  jest.setTimeout(30000);

  beforeEach(async () => {
    await restartServices();
  });

  afterAll(async () => {
    await stopService(bookingProcess);
    await stopService(inventoryProcess);
  });

  test("INT-01: reserva exitosa de una habitación disponible", async () => {
    const response = await request(BOOKING_URL).post("/bookings").send({
      customerName: "Ana Pérez",
      roomId: "R101",
      nights: 2
    });

    expect(response.status).toBe(202);
    expect(response.body).toEqual(expect.objectContaining({
      data: expect.objectContaining({
        customerName: "Ana Pérez",
        roomId: "R101",
        nights: 2,
        status: "CONFIRMED"
      })
    }));
    expect(response.body.data.id).toMatch(/^B\d{4}$/);

    const inventory = await request(INVENTORY_URL).get("/rooms/R101");
    expect(inventory.status).toBe(200);
    expect(inventory.body.data.available).toBe(false);

    const bookings = await request(BOOKING_URL).get("/bookings");
    expect(bookings.status).toBe(200);
    expect(bookings.body.data).toHaveLength(1);
  });

  test("INT-02: reserva rechazada para una habitación no disponible", async () => {
    const response = await request(BOOKING_URL).post("/bookings").send({
      customerName: "Carla Díaz",
      roomId: "R103",
      nights: 1
    });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "ROOM_UNAVAILABLE",
        message: "La habitación no está disponible"
      }
    });

    const bookings = await request(BOOKING_URL).get("/bookings");
    expect(bookings.body.data).toHaveLength(0);
  });

  test("INT-03: reserva rechazada para una habitación inexistente", async () => {
    const response = await request(BOOKING_URL).post("/bookings").send({
      customerName: "Luis Soto",
      roomId: "NOPE",
      nights: 1
    });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "ROOM_NOT_FOUND",
        message: "Habitación no encontrada"
      }
    });

    const bookings = await request(BOOKING_URL).get("/bookings");
    expect(bookings.body.data).toHaveLength(0);
  });

  test("INT-04: datos inválidos no requieren una consulta a Inventory", async () => {
    await stopService(inventoryProcess);

    const response = await request(BOOKING_URL).post("/bookings").send({
      customerName: "",
      roomId: "R101",
      nights: 2
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");

    const bookings = await request(BOOKING_URL).get("/bookings");
    expect(bookings.body.data).toHaveLength(0);
  });

  test("INT-05: Inventory fuera de servicio devuelve 503 sin crear reserva", async () => {
    await stopService(inventoryProcess);

    const response = await request(BOOKING_URL).post("/bookings").send({
      customerName: "María Rojas",
      roomId: "R101",
      nights: 3
    });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: {
        code: "INVENTORY_SERVICE_UNAVAILABLE",
        message: "No fue posible comunicarse con Inventario"
      }
    });

    const bookings = await request(BOOKING_URL).get("/bookings");
    expect(bookings.body.data).toHaveLength(0);
  });

  test("INT-06: solicitudes concurrentes no crean reservas duplicadas", async () => {
    const payload = {
      customerName: "Usuario Concurrente",
      roomId: "R102",
      nights: 1
    };

    const responses = await Promise.all([
      request(BOOKING_URL).post("/bookings").send(payload),
      request(BOOKING_URL).post("/bookings").send(payload)
    ]);

    const successful = responses.filter(response => response.status === 201);
    const conflicted = responses.filter(response => response.status === 409);
    expect(successful).toHaveLength(1);
    expect(conflicted).toHaveLength(1);
    expect(conflicted[0].body.error.code).toBe("ROOM_UNAVAILABLE");

    const inventory = await request(INVENTORY_URL).get("/rooms/R102");
    expect(inventory.status).toBe(200);
    expect(inventory.body.data.available).toBe(false);

    const bookings = await request(BOOKING_URL).get("/bookings");
    expect(bookings.status).toBe(200);
    expect(bookings.body.data).toHaveLength(1);
    expect(bookings.body.data.filter(booking => booking.roomId === "R102")).toHaveLength(1);
  });
});

const { test, expect } = require("@playwright/test");
const { ReservationPage } = require("./pages/reservation.page");
const { startServices } = require("./support/services");

let services;

test.beforeEach(async ({ page }) => {
  services = await startServices();
  await new ReservationPage(page).open();
});

test.afterEach(async () => {
  if (services) {
    await services.stop();
    services = undefined;
  }
});

test("UI-01: carga la pantalla y presenta las habitaciones", async ({ page }) => {
  const reservation = new ReservationPage(page);

  await expect(reservation.roomCard("R101")).toContainText("Suite Andina");
  await expect(reservation.roomCard("R101")).toContainText("Disponible");
  await expect(reservation.roomCard("R102")).toContainText("Habitación Ejecutiva");
  await expect(reservation.roomCard("R103")).toContainText("No disponible");
});

test("UI-02: la habitación no disponible no aparece como opción seleccionable", async ({ page }) => {
  const reservation = new ReservationPage(page);

  await expect(reservation.roomSelect.locator('option[value="R101"]')).toHaveCount(1);
  await expect(reservation.roomSelect.locator('option[value="R102"]')).toHaveCount(1);
  await expect(reservation.roomSelect.locator('option[value="R103"]')).toHaveCount(0);
});

test("UI-03: el usuario completa una reserva válida y recibe confirmación", async ({ page }) => {
  const reservation = new ReservationPage(page);

  await reservation.createBooking({
    customerName: "Huésped UI Tres",
    roomId: "R101",
    nights: 2
  });

  await expect(reservation.message).toContainText(/Reserva B\d{4} confirmada correctamente/);
  await expect(reservation.bookingList).toContainText("Huésped UI Tres");
  await expect(reservation.bookingList).toContainText("CONFIRMED");
});

test("UI-04: los campos requeridos muestran validación cuando el envío está incompleto", async ({ page }) => {
  const reservation = new ReservationPage(page);

  await reservation.confirmButton.click();

  const validationMessage = await reservation.customerName.evaluate(input => input.validationMessage);
  expect(validationMessage).not.toBe("");
  await expect(reservation.bookingList).toHaveText("Todavía no hay reservas.");
});

test("UI-05: después de reservar, la habitación deja de estar disponible y aparece la reserva", async ({ page }) => {
  const reservation = new ReservationPage(page);

  await reservation.createBooking({
    customerName: "Huésped UI Cinco",
    roomId: "R102",
    nights: 3
  });

  await expect(reservation.message).toContainText(/confirmada correctamente/);
  await expect(reservation.roomCard("R102")).toContainText("No disponible");
  await expect(reservation.roomSelect.locator('option[value="R102"]')).toHaveCount(0);
  await expect(reservation.bookingList).toContainText("Huésped UI Cinco");
  await expect(reservation.bookingList).toContainText("R102");
});

const { expect } = require("@playwright/test");

class ReservationPage {
  constructor(page) {
    this.page = page;
    this.customerName = page.getByLabel("Nombre del huésped");
    this.roomSelect = page.getByLabel("Habitación");
    this.nights = page.getByLabel("Noches");
    this.confirmButton = page.getByRole("button", { name: "Confirmar reserva" });
    this.message = page.getByRole("status");
    this.bookingList = page.locator("#booking-list");
  }

  async open() {
    await this.page.goto("/");
    await expect(this.page.getByText("Servicios operativos")).toBeVisible();
    await expect(this.page.getByRole("heading", { name: "Habitaciones disponibles" })).toBeVisible();
  }

  roomCard(roomId) {
    return this.page.locator("#room-list article").filter({ hasText: roomId });
  }

  async createBooking({ customerName, roomId, nights }) {
    await this.customerName.fill(customerName);
    await this.roomSelect.selectOption(roomId);
    await this.nights.fill(String(nights));
    await this.confirmButton.click();
  }
}

module.exports = { ReservationPage };

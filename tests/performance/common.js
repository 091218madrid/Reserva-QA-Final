import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const gatewayUrl = (__ENV.GATEWAY_URL || "http://127.0.0.1:3000").replace(/\/$/, "");

if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(gatewayUrl)) {
  throw new Error("Las pruebas k6 de Reserva360 sólo pueden apuntar a localhost.");
}

const getRoomsDuration = new Trend("get_rooms_duration", true);
const bookingDuration = new Trend("booking_duration", true);
const successfulBookings = new Counter("successful_bookings");
const functionalRejections = new Counter("functional_rejections");
const technicalErrors = new Counter("technical_errors");
const functionalRejectionRate = new Rate("functional_rejection_rate");
const unexpectedResponseRate = new Rate("unexpected_response_rate");

http.setResponseCallback(http.expectedStatuses(200, 201, 409));

export const summaryTrendStats = ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"];

export const loadThresholds = {
  http_req_failed: ["rate<0.01"],
  get_rooms_duration: ["p(95)<800"],
  booking_duration: ["p(95)<1500"],
  checks: ["rate>0.99"],
  unexpected_response_rate: ["rate<0.01"]
};

export default function () {
  const roomId = (__VU + __ITER) % 2 === 0 ? "R101" : "R102";
  const getResponse = http.get(`${gatewayUrl}/api/inventory/rooms`, {
    tags: { operation: "get_rooms" }
  });
  getRoomsDuration.add(getResponse.timings.duration);
  const roomsOk = getResponse.status === 200 && isRoomList(getResponse);
  check(getResponse, {
    "GET rooms returns 200 with room data": () => roomsOk
  });
  unexpectedResponseRate.add(!roomsOk);

  const bookingResponse = http.post(
    `${gatewayUrl}/api/bookings/bookings`,
    JSON.stringify({
      customerName: `K6 VU-${__VU} ITER-${__ITER}`,
      roomId,
      nights: 1
    }),
    {
      headers: { "content-type": "application/json" },
      tags: { operation: "create_booking" }
    }
  );
  bookingDuration.add(bookingResponse.timings.duration);

  const body = parseJson(bookingResponse);
  const confirmed = bookingResponse.status === 201 &&
    body && body.data && body.data.status === "CONFIRMED" &&
    body.data.roomId === roomId;
  const expectedConflict = bookingResponse.status === 409 &&
    body && body.error && body.error.code === "ROOM_UNAVAILABLE";
  const expectedResponse = Boolean(confirmed || expectedConflict);

  check(bookingResponse, {
    "booking is confirmed or rejected as ROOM_UNAVAILABLE": () => expectedResponse
  });
  unexpectedResponseRate.add(!expectedResponse);
  functionalRejectionRate.add(Boolean(expectedConflict));

  if (confirmed) {
    successfulBookings.add(1);
  } else if (expectedConflict) {
    functionalRejections.add(1);
  } else {
    technicalErrors.add(1);
  }

  const thinkTime = Number(__ENV.THINK_TIME_SECONDS || "1");
  if (thinkTime > 0) sleep(thinkTime);
}

function isRoomList(response) {
  const body = parseJson(response);
  return Boolean(body && Array.isArray(body.data));
}

function parseJson(response) {
  try {
    return response.json();
  } catch (_error) {
    return null;
  }
}

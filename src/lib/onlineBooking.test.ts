import { parseOnlineBooking, whatsAppUrl } from "./onlineBooking";

test("no choice yet means off, whatever is stored", () => {
  expect(parseOnlineBooking(undefined)).toEqual({
    enabled: false,
    confirmMode: null,
  });
  expect(parseOnlineBooking({ enabled: true, confirmMode: "x" })).toEqual({
    enabled: false,
    confirmMode: null,
  });
  expect(parseOnlineBooking({ enabled: true, confirmMode: "approve" })).toEqual(
    { enabled: true, confirmMode: "approve" },
  );
});

test("whatsAppUrl adds the India code to 10-digit numbers only", () => {
  expect(whatsAppUrl("Hi there", "9876543210")).toBe(
    "https://wa.me/919876543210?text=Hi%20there",
  );
  expect(whatsAppUrl("Hi", "+971501234567")).toBe(
    "https://wa.me/971501234567?text=Hi",
  );
  expect(whatsAppUrl("Hi")).toBe("https://wa.me/?text=Hi");
});

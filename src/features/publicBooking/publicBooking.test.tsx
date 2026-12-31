import { vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const T930 = Date.UTC(2026, 10, 2, 4, 0);
const T1700 = Date.UTC(2026, 10, 2, 11, 30);
const D1 = Date.UTC(2026, 10, 1, 18, 30);
const D2 = D1 + 86_400_000;

const handlers = vi.hoisted(
  () => ({}) as Record<string, ReturnType<typeof vi.fn>>,
);
vi.mock("firebase/functions", () => ({
  httpsCallable: (_f: unknown, name: string) => async (d: unknown) => ({
    data: await handlers[name](d),
  }),
}));
vi.mock("../../lib/firebase", () => ({ functions: {}, db: {}, auth: {} }));
vi.mock("./Turnstile", () => ({
  default: ({ onToken }: { onToken: (t: string) => void }) => (
    <button type="button" onClick={() => onToken("human")}>
      I am human
    </button>
  ),
}));
import BookPage from "./BookPage";
import BookingStatusPage from "./BookingStatusPage";

const page = (over = {}) => ({
  open: true,
  name: "Sunrise",
  logoDataUrl: "",
  primaryColor: "",
  phone: "0481 1",
  address: "Kottayam",
  timeZone: "Asia/Kolkata",
  confirmMode: "instant",
  days: [
    { date: D1, slots: [T930, T1700] },
    { date: D2, slots: [T930 + 86_400_000] },
  ],
  ...over,
});
const view = (over = {}) => ({
  clinicId: "c1",
  clinicName: "Sunrise",
  clinicPhone: "0481 1",
  logoDataUrl: "",
  primaryColor: "",
  timeZone: "Asia/Kolkata",
  start: T930,
  end: T930 + 900_000,
  status: "booked",
  canCancel: true,
  ...over,
});
const failWith = (
  reason: string,
  message: string,
  code = "functions/failed-precondition",
) => Object.assign(new Error(message), { code, details: { reason } });

const show = (at: string) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="/book/:clinicSlug" element={<BookPage />} />
          <Route
            path="/book/:clinicSlug/b/:token"
            element={<BookingStatusPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
const fill = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "9:30 AM" }));
  await userEvent.type(screen.getByLabelText(/Patient's name/), "Asha");
  await userEvent.type(screen.getByLabelText(/Phone number/), "9876543210");
};

beforeEach(() => {
  window.scrollTo = vi.fn() as never;
  handlers.getBookingPage = vi.fn().mockResolvedValue(page());
  handlers.bookOnline = vi
    .fn()
    .mockResolvedValue({ token: "tok", status: "booked" });
  handlers.getOnlineBooking = vi.fn().mockResolvedValue(view());
  handlers.cancelOnlineBooking = vi
    .fn()
    .mockResolvedValue(view({ status: "cancelled", canCancel: false }));
});

test("books a time and lands on the confirmed page", async () => {
  show("/book/c1");
  await fill();
  const submit = screen.getByRole("button", { name: "Book appointment" });
  expect(submit).toBeDisabled(); // until the bot check passes
  await userEvent.click(screen.getByRole("button", { name: "I am human" }));
  await userEvent.click(submit);
  expect(handlers.bookOnline).toHaveBeenCalledWith({
    clinicId: "c1",
    start: T930,
    name: "Asha",
    phone: "9876543210",
    note: "",
    captcha: "human",
  });
  expect(
    await screen.findByRole("heading", { name: "You're booked" }),
  ).toBeInTheDocument();
  expect(handlers.getOnlineBooking).toHaveBeenCalledWith({ token: "tok" });
});

test("ask-first clinics get a request, and the page says so", async () => {
  handlers.getBookingPage.mockResolvedValue(page({ confirmMode: "approve" }));
  handlers.getOnlineBooking.mockResolvedValue(view({ status: "requested" }));
  show("/book/c1");
  expect(
    await screen.findByText(/The clinic will confirm it/),
  ).toBeInTheDocument();
  await fill();
  await userEvent.click(screen.getByRole("button", { name: "I am human" }));
  await userEvent.click(screen.getByRole("button", { name: "Send request" }));
  expect(
    await screen.findByRole("heading", { name: "Request sent" }),
  ).toBeInTheDocument();
});

test("another day shows its own times", async () => {
  show("/book/c1");
  expect(
    await screen.findByRole("button", { name: "5:00 PM" }),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Tuesday/ }));
  expect(screen.queryByRole("button", { name: "5:00 PM" })).toBeNull();
});

test("a time taken meanwhile: says so, reloads times, keeps what was typed", async () => {
  handlers.bookOnline.mockRejectedValueOnce(
    failWith(
      "slot-taken",
      "Someone just took that time. Choose another.",
      "functions/already-exists",
    ),
  );
  show("/book/c1");
  await fill();
  handlers.getBookingPage.mockResolvedValue(
    page({ days: [{ date: D1, slots: [T1700] }] }),
  );
  await userEvent.click(screen.getByRole("button", { name: "I am human" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Book appointment" }),
  );
  expect(
    await screen.findByText(/Someone just took that time/),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "9:30 AM" })).toBeNull(),
  );
  await userEvent.click(screen.getByRole("button", { name: "5:00 PM" }));
  expect(screen.getByLabelText(/Patient's name/)).toHaveValue("Asha");
  expect(
    screen.getByRole("button", { name: "Book appointment" }),
  ).toBeDisabled(); // needs a fresh check
});

test("closed and fully booked pages explain what to do", async () => {
  handlers.getBookingPage.mockResolvedValue({ open: false });
  const { unmount } = show("/book/c1");
  expect(
    await screen.findByText("Online booking isn't open"),
  ).toBeInTheDocument();
  unmount();
  handlers.getBookingPage.mockResolvedValue(page({ days: [] }));
  show("/book/c1");
  expect(await screen.findByText(/no free times/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Call 0481 1" })).toHaveAttribute(
    "href",
    "tel:0481 1",
  );
});

test("the patient can cancel, after confirming", async () => {
  show("/book/c1/b/tok");
  await userEvent.click(
    await screen.findByRole("button", { name: "Cancel booking" }),
  );
  expect(handlers.cancelOnlineBooking).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Yes, cancel it" }));
  expect(
    await screen.findByRole("heading", { name: "Booking cancelled" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Book another time" }),
  ).toHaveAttribute("href", "/book/c1");
});

test("an unknown link says so", async () => {
  handlers.getOnlineBooking.mockRejectedValue(
    failWith("", "x", "functions/not-found"),
  );
  show("/book/c1/b/nope");
  expect(
    await screen.findByText(/couldn't find this booking/),
  ).toBeInTheDocument();
});

import { vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { OnlineBookingSetting } from "../../lib/onlineBooking";

const state = vi.hoisted(() => ({ value: undefined as unknown, hours: true }));
const mutate = vi.hoisted(() => vi.fn());
vi.mock("../../lib/onlineBooking", async (orig) => ({
  ...(await orig<typeof import("../../lib/onlineBooking")>()),
  useOnlineBooking: () => ({ data: state.value, isError: false }),
  useSaveOnlineBooking: () => ({ mutate, isPending: false }),
}));
vi.mock("../../lib/schedule", () => ({
  useSchedule: () => ({ data: {} }),
  hasHours: () => state.hours,
}));
vi.mock("../auth/useAuth", () => ({
  useAuth: () => ({ user: { email: "Owner@X.com" } }),
}));
vi.mock("../../components/useToast", () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));
import OnlineBookingSection from "./OnlineBookingSection";

const show = (v: OnlineBookingSetting, hours = true) => {
  state.value = v;
  state.hours = hours;
  render(<OnlineBookingSection clinicId="c1" clinicName="Sunrise" />);
};
const sw = () =>
  screen.getByRole("checkbox", { name: "Let patients book online" });
beforeEach(() => mutate.mockReset());

test("asks clearly with nothing chosen, and can't be switched on until answered", async () => {
  show({ enabled: false, confirmMode: null });
  expect(
    screen.getByRole("radiogroup", {
      name: "When a patient books online, what should happen?",
    }),
  ).toBeInTheDocument();
  for (const r of screen.getAllByRole("radio")) expect(r).not.toBeChecked();
  expect(sw()).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull();
  await userEvent.click(screen.getByRole("radio", { name: /Ask me first/ }));
  expect(mutate.mock.calls[0][0]).toEqual({
    enabled: false,
    confirmMode: "approve",
    by: "owner@x.com",
  });
});

test("switching on keeps the answer", async () => {
  show({ enabled: false, confirmMode: "instant" });
  await userEvent.click(sw());
  expect(mutate.mock.calls[0][0]).toMatchObject({
    enabled: true,
    confirmMode: "instant",
  });
});

test("needs clinic hours to switch on, but can always be switched off", () => {
  show({ enabled: false, confirmMode: "instant" }, false);
  expect(sw()).toBeDisabled();
  expect(screen.getByText(/Set your clinic hours first/)).toBeInTheDocument();
});

test("shows the link and sharing once on, and changing the answer stays on", async () => {
  show({ enabled: true, confirmMode: "instant" });
  expect(
    screen.getByText(`${window.location.origin}/book/c1`),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Share on WhatsApp" }),
  ).toHaveAttribute(
    "href",
    expect.stringContaining("https://wa.me/?text=Book%20your"),
  );
  await userEvent.click(screen.getByRole("radio", { name: /Ask me first/ }));
  expect(mutate.mock.calls[0][0]).toMatchObject({
    enabled: true,
    confirmMode: "approve",
  });
});

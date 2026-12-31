import { vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SeatError, type Seat } from "../../lib/seats";

const seats = vi.hoisted(() => ({ value: [] as Seat[] }));
const addMutate = vi.hoisted(() => vi.fn());
const removeMutate = vi.hoisted(() => vi.fn());
const showToast = vi.hoisted(() => vi.fn());

vi.mock("../../lib/useSeats", () => ({
  useSeats: () => ({ status: "success", data: seats.value }),
  useInviteUser: () => ({ mutate: addMutate, isPending: false }),
  useRemoveUser: () => ({ mutate: removeMutate, isPending: false }),
}));
vi.mock("../../lib/clinicQueries", () => ({
  useClinic: () => ({
    data: { id: "c1", name: "C1", createdAt: 0, ownerEmail: "owner@x.com" },
  }),
}));
vi.mock("../auth/useAuth", () => ({
  useAuth: () => ({ user: { email: "owner@x.com" }, loading: false }),
}));
vi.mock("../../components/useToast", () => ({
  useToast: () => ({ showToast }),
}));

import PeoplePage from "./PeoplePage";
import { PageChromeProvider } from "../../components/PageChrome";

const renderPage = () =>
  render(
    <PageChromeProvider>
      <MemoryRouter initialEntries={["/c1/people"]}>
        <Routes>
          <Route path="/:clinicSlug/people" element={<PeoplePage />} />
        </Routes>
      </MemoryRouter>
    </PageChromeProvider>,
  );

const MAX = "This clinic has the maximum of 3 users.";

beforeEach(() => {
  seats.value = [
    { seat: "1", email: "owner@x.com" },
    { seat: "2", email: "m@x.com" },
  ];
  addMutate.mockReset();
  removeMutate.mockReset();
  showToast.mockReset();
});

test("lists seats with Owner and Member chips and the count", () => {
  renderPage();
  expect(screen.getByText("owner@x.com")).toBeInTheDocument();
  expect(screen.getByText("m@x.com")).toBeInTheDocument();
  expect(screen.getByText("Owner")).toBeInTheDocument();
  expect(screen.getByText("Member")).toBeInTheDocument();
  expect(screen.getByText("2 of 3 users")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Invited people sign in with Google, or with Create account on the login page, then tap Join. They have no access until they do.",
    ),
  ).toBeInTheDocument();
});

test("invites a user with the current seats and signed-in email", async () => {
  const user = userEvent.setup();
  renderPage();
  await user.type(screen.getByLabelText(/email/i), "new@x.com");
  await user.click(screen.getByRole("button", { name: "Invite" }));
  expect(addMutate).toHaveBeenCalledWith(
    {
      clinicName: "C1",
      email: "new@x.com",
      invitedBy: "owner@x.com",
      seats: seats.value,
    },
    expect.any(Object),
  );
});

test("disables adding at 3 users", () => {
  seats.value = [...seats.value, { seat: "3", email: "z@x.com" }];
  renderPage();
  expect(screen.getByRole("button", { name: "Invite" })).toBeDisabled();
  expect(screen.getByText(MAX)).toBeInTheDocument();
});

test.each([
  ["duplicate", "Already a user of this clinic."],
  ["superadmin", "Enter a valid email address."],
  ["invalid", "Enter a valid email address."],
  ["unavailable", "This email can't be invited."],
  [
    "blocked",
    "The administrator turned this user off. Only they can remove them.",
  ],
  ["full", MAX],
] as const)("maps %s error to a toast", async (code, message) => {
  const user = userEvent.setup();
  addMutate.mockImplementation((_v, opts) => opts.onError(new SeatError(code)));
  renderPage();
  await user.type(screen.getByLabelText(/email/i), "new@x.com");
  await user.click(screen.getByRole("button", { name: "Invite" }));
  expect(showToast).toHaveBeenCalledWith(message, "error");
});

test("clears the field after a successful add", async () => {
  const user = userEvent.setup();
  addMutate.mockImplementation((_v, opts) => opts.onSuccess());
  renderPage();
  await user.type(screen.getByLabelText(/email/i), "new@x.com");
  await user.click(screen.getByRole("button", { name: "Invite" }));
  await waitFor(() => expect(screen.getByLabelText(/email/i)).toHaveValue(""));
});

test("removes a member after confirmation, never the owner", async () => {
  const user = userEvent.setup();
  renderPage();
  expect(
    screen.queryByRole("button", { name: "Remove owner@x.com" }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Remove m@x.com" }));
  const dialog = screen.getByRole("dialog");
  expect(
    within(dialog).getByText(
      "Remove m@x.com? They will lose access immediately.",
    ),
  ).toBeInTheDocument();
  await user.click(within(dialog).getByRole("button", { name: "Remove" }));
  expect(removeMutate).toHaveBeenCalledWith(
    { seat: seats.value[1], ownerEmail: "owner@x.com" },
    expect.any(Object),
  );
});

test("shows an unanswered invitation and withdraws it", async () => {
  seats.value = [
    { seat: "1", email: "owner@x.com" },
    { seat: "2", email: "m@x.com", pending: true },
  ];
  const user = userEvent.setup();
  renderPage();
  expect(screen.getByText("Invited")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Remove m@x.com" }));
  await user.click(screen.getByRole("button", { name: "Withdraw" }));
  expect(removeMutate).toHaveBeenCalledWith(
    { seat: seats.value[1], ownerEmail: "owner@x.com" },
    expect.any(Object),
  );
});

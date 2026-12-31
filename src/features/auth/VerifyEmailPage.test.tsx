import { vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  user: null as null | { uid: string; email: string },
  sendPasswordLink: vi.fn(),
  signOut: vi.fn(),
  showToast: vi.fn(),
}));
vi.mock("firebase/auth", () => ({ signOut: () => h.signOut() }));
vi.mock("../../lib/firebase", () => ({ auth: {} }));
vi.mock("../../lib/passwordLink", () => ({
  sendPasswordLink: (...a: unknown[]) => h.sendPasswordLink(...a),
  passwordLinkError: () => "link error",
}));
vi.mock("./useAuth", () => ({
  useAuth: () => ({ user: h.user, loading: false }),
}));
vi.mock("../../components/useToast", () => ({
  useToast: () => ({ showToast: h.showToast }),
}));

import VerifyEmailPage from "./VerifyEmailPage";

const renderPage = (qc = new QueryClient()) =>
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/verify-email"]}>
        <Routes>
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/login" element={<div>login page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.resetAllMocks();
  h.user = { uid: "u1", email: "new@gmail.com" };
});

test("redirects to /login when nobody is signed in", () => {
  h.user = null;
  renderPage();
  expect(screen.getByText("login page")).toBeInTheDocument();
});

test("sends nothing until asked, then emails the link and points to sign-in", async () => {
  const qc = new QueryClient();
  qc.setQueryData(["access", "u1"], "unconfirmed");
  renderPage(qc);
  expect(screen.getByText("new@gmail.com")).toBeInTheDocument();
  expect(h.sendPasswordLink).not.toHaveBeenCalled();
  await userEvent.click(
    screen.getByRole("button", { name: "Email me the link" }),
  );
  expect(h.sendPasswordLink).toHaveBeenCalledWith("new@gmail.com");
  await userEvent.click(
    await screen.findByRole("button", { name: "Go to sign in" }),
  );
  expect(await screen.findByText("login page")).toBeInTheDocument();
  expect(h.signOut).toHaveBeenCalled();
  expect(qc.getQueryData(["access", "u1"])).toBeUndefined();
});

test("says when the email could not be sent", async () => {
  h.sendPasswordLink.mockRejectedValue(new Error("x"));
  renderPage();
  await userEvent.click(
    screen.getByRole("button", { name: "Email me the link" }),
  );
  expect(h.showToast).toHaveBeenCalledWith("link error", "error");
  expect(
    screen.getByRole("button", { name: "Use a different account" }),
  ).toBeInTheDocument();
});

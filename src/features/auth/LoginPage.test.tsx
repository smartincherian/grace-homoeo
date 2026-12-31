import { vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  sendPasswordLink: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {},
  signInWithEmailAndPassword: (...a: unknown[]) =>
    h.signInWithEmailAndPassword(...a),
  signInWithPopup: (...a: unknown[]) => h.signInWithPopup(...a),
  signOut: (...a: unknown[]) => h.signOut(...a),
}));
vi.mock("react-router-dom", async (orig) => ({
  ...(await orig<typeof import("react-router-dom")>()),
  useNavigate: () => h.navigate,
}));
vi.mock("../../lib/firebase", () => ({ auth: { name: "auth" } }));
vi.mock("../../lib/access", () => ({
  getAccess: vi.fn(),
  homePath: vi.fn(),
}));
vi.mock("../../lib/passwordLink", () => ({
  sendPasswordLink: (...a: unknown[]) => h.sendPasswordLink(...a),
  passwordLinkError: () => "link error",
}));
vi.mock("../../lib/ensureUserDoc", () => ({ ensureUserDoc: vi.fn() }));
const showToast = vi.fn();
vi.mock("../../components/useToast", () => ({
  useToast: () => ({ showToast }),
}));

import { getAccess } from "../../lib/access";
import { ensureUserDoc } from "../../lib/ensureUserDoc";
import LoginPage from "./LoginPage";

const renderLogin = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  showToast.mockReset();
  Object.values(h).forEach((f) => f.mockReset());
});

test("shows the product brand and footer, no clinic Grace text", () => {
  const { container } = renderLogin();
  expect(
    screen.getByRole("heading", { name: "Grace Medica" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Clinic Manager")).toBeInTheDocument();
  expect(screen.getByText(/digital partner/i)).toBeInTheDocument();
  expect(screen.queryByLabelText("Scripture")).toBeNull();
  // The partner badge links to graceissufficient.net; check the rest.
  container.querySelector("footer")?.remove();
  // The product name is "Grace Medica"; nothing else may mention Grace.
  expect(container.textContent?.replace(/Grace Medica/g, "")).not.toMatch(
    /grace/i,
  );
});

test("Forgot password asks for an email first", async () => {
  const user = userEvent.setup();
  renderLogin();
  await user.click(screen.getByRole("button", { name: /forgot password/i }));
  expect(h.sendPasswordLink).not.toHaveBeenCalled();
  expect(showToast).toHaveBeenCalledWith(
    expect.stringMatching(/enter your email/i),
    "info",
  );
});

test("Forgot password sends a reset email to the typed address", async () => {
  h.sendPasswordLink.mockResolvedValue(undefined);
  const user = userEvent.setup();
  renderLogin();
  await user.type(screen.getByLabelText(/email/i), "doc@gmail.com");
  await user.click(screen.getByRole("button", { name: /forgot password/i }));
  expect(h.sendPasswordLink).toHaveBeenCalledWith("doc@gmail.com", false);
  await waitFor(() =>
    expect(showToast).toHaveBeenCalledWith(
      expect.stringMatching(/reset link/i),
      "success",
    ),
  );
});

test("password sign-in of an unverified user goes to /verify-email", async () => {
  h.signInWithEmailAndPassword.mockResolvedValue({
    user: { uid: "u1", email: "doc@gmail.com", emailVerified: false },
  });
  const user = userEvent.setup();
  renderLogin();
  await user.type(screen.getByLabelText(/email/i), "doc@gmail.com");
  await user.type(screen.getByLabelText(/password/i), "secret1");
  await user.click(screen.getByRole("button", { name: "Sign In" }));
  await waitFor(() =>
    expect(h.navigate).toHaveBeenCalledWith("/verify-email", { replace: true }),
  );
  expect(getAccess).not.toHaveBeenCalled();
  expect(h.signOut).not.toHaveBeenCalled();
  expect(showToast).not.toHaveBeenCalled();
});

const create = async () => {
  const user = userEvent.setup();
  renderLogin();
  await user.click(screen.getByRole("button", { name: /create account/i }));
  expect(screen.queryByLabelText(/password/i)).toBeNull();
  await user.type(screen.getByLabelText(/email/i), "new@gmail.com");
  await user.click(screen.getByRole("button", { name: "Create account" }));
};

test("Create account emails a link instead of taking a password, then shows sign-in", async () => {
  h.sendPasswordLink.mockResolvedValue(undefined);
  await create();
  expect(h.sendPasswordLink).toHaveBeenCalledWith("new@gmail.com", true);
  expect(await screen.findByLabelText(/password/i)).toBeInTheDocument();
  expect(showToast).toHaveBeenCalledWith(
    expect.stringMatching(/link to choose a password/i),
    "success",
  );
});

test("Create account reports a failed send and stays put", async () => {
  h.sendPasswordLink.mockRejectedValue(new Error("x"));
  await create();
  await waitFor(() =>
    expect(showToast).toHaveBeenCalledWith("link error", "error"),
  );
  expect(screen.queryByLabelText(/password/i)).toBeNull();
});

const googleSignIn = async (access: unknown) => {
  h.signInWithPopup.mockResolvedValue({
    user: { uid: "u1", email: "new@gmail.com", emailVerified: true },
  });
  vi.mocked(getAccess).mockResolvedValue(access as never);
  renderLogin();
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: /continue with google/i }));
};

test("Google sign-in with no clinic goes to /setup without ensureUserDoc or a toast", async () => {
  await googleSignIn("signup");
  await waitFor(() =>
    expect(h.navigate).toHaveBeenCalledWith("/setup", { replace: true }),
  );
  expect(ensureUserDoc).not.toHaveBeenCalled();
  expect(h.signOut).not.toHaveBeenCalled();
  expect(showToast).not.toHaveBeenCalled();
});

test("Google sign-in with no access still toasts and signs out", async () => {
  await googleSignIn(null);
  await waitFor(() =>
    expect(showToast).toHaveBeenCalledWith(
      "new@gmail.com is not allowed to sign in.",
      "error",
    ),
  );
  expect(h.signOut).toHaveBeenCalled();
  expect(h.navigate).not.toHaveBeenCalled();
});

test("a password nobody confirmed goes to /verify-email", async () => {
  await googleSignIn("unconfirmed");
  await waitFor(() =>
    expect(h.navigate).toHaveBeenCalledWith("/verify-email", { replace: true }),
  );
  expect(ensureUserDoc).not.toHaveBeenCalled();
});

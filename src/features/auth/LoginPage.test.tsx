import { vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {},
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

test("offers Google sign-in only", () => {
  renderLogin();
  expect(screen.queryByLabelText(/email|password/i)).toBeNull();
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
    "Continue with Google",
  ]);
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

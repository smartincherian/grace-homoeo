// Loaded on demand (see callFunction in aiSummary.ts) so the Functions SDK
// stays out of the startup bundle; only the AI summary uses it.
import { getFunctions, connectFunctionsEmulator } from "firebase/functions";
import { app } from "./firebase";

export const functions = getFunctions(app, "asia-south1");

if (import.meta.env.VITE_USE_EMULATOR === "true") {
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
}

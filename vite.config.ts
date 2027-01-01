/// <reference types="vitest" />
import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Grace Medica",
        short_name: "Grace Medica",
        description: "Homoeo Clinic Manager",
        theme_color: "#f4f6fb",
        background_color: "#f4f6fb",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // Stable vendor chunks: an app-only release leaves these cached.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("/firebase/") || id.includes("/@firebase/")) {
            // Functions is loaded on demand (AI summary only): keep it apart.
            return id.includes("functions") ? undefined : "firebase";
          }
          if (id.includes("/@mui/") || id.includes("/@emotion/")) return "mui";
          if (
            /\/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run)\//.test(
              id,
            )
          )
            return "react";
          return undefined;
        },
      },
    },
  },
  test: {
    globals: true,
    exclude: [...configDefaults.exclude, "rules-tests/**", "functions/**"],
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
  },
});

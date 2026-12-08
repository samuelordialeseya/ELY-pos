import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";
import process from "node:process";

const deliveryProxy = {
  "/api/delivery-notifications": "http://127.0.0.1:5191",
  "/google.firestore.v1.Firestore": "http://127.0.0.1:8185",
  "/v1/projects/demo-ely-delivery": "http://127.0.0.1:8185",
  "/identitytoolkit.googleapis.com": "http://127.0.0.1:9195",
  "/securetoken.googleapis.com": "http://127.0.0.1:9195"
};
const https = process.env.DELIVERY_HTTPS_CERT && process.env.DELIVERY_HTTPS_KEY ? {
  cert: readFileSync(process.env.DELIVERY_HTTPS_CERT),
  key: readFileSync(process.env.DELIVERY_HTTPS_KEY)
} : undefined;

export default defineConfig({
  server: {
    port: 5180,
    strictPort: false,
    host: true,
    https,
    proxy: process.env.VITE_DELIVERY_LOCAL === "true" ? deliveryProxy : undefined
  },
  preview: {
    port: 5180,
    strictPort: false,
    host: true,
    https,
    proxy: process.env.VITE_DELIVERY_LOCAL === "true" ? deliveryProxy : undefined
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("firebase") || id.includes("@firebase")) {
              return "vendor-firebase";
            }
            if (id.includes("@phosphor-icons")) {
              return "vendor-icons";
            }
            if (id.includes("html2canvas")) {
              return "vendor-canvas";
            }
            if (id.includes("driver.js")) {
              return "vendor-tour";
            }
            if (id.includes("react") || id.includes("scheduler")) {
              return "vendor-react";
            }
          }
        }
      }
    }
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        importScripts: ["/delivery-push.js"],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true
      },
      manifest: {
        name: "ELY.pos — Retail Platform",
        short_name: "ELY.pos",
        description: "Fast, touch-first POS for fresh produce & small retail",
        theme_color: "#ffffff",
        background_color: "#ffffff",
        display: "standalone",
        start_url: ".",
        icons: [
          {
            src: "icon-192.png",
            sizes: "192x192",
            type: "image/png"
          },
          {
            src: "icon-512.png",
            sizes: "512x512",
            type: "image/png"
          }
        ]
      }
    })
  ]
});

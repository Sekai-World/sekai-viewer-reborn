import adapter from "@sveltejs/adapter-node";
import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    sveltekit({
      adapter: adapter(),
      // A new deployment is noticed within ten minutes, as in the other apps.
      version: { pollInterval: 600_000 }
    }),
    tailwindcss()
  ],
  server: { host: "localhost", strictPort: true }
});

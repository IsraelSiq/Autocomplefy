import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "jsdom" },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup: "index.html",
        content: "src/content.ts",
        background: "src/background.ts"
      },
      output: {
        entryFileNames: "[name].js"
      }
    }
  }
});

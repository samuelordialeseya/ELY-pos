import { defineConfig } from "vitest/config";

// Rules tests need the Firestore emulator, so they are kept out of `npm test`.
// Run them with `npm run test:rules`.
export default defineConfig({
  test: {
    include: ["rules-tests/**/*.rules.mjs"],
    environment: "node",
    testTimeout: 20000,
    fileParallelism: false
  }
});

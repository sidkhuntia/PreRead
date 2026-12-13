// Run from web/: pnpm exec vitest run --config ../deploy/option-b/test/live/vitest.config.ts
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
export default {
  root: fileURLToPath(new URL("../../../../web", import.meta.url)),
  test: { dir: here, include: ["*.live.test.ts"] },
  server: { fs: { strict: false } },
};

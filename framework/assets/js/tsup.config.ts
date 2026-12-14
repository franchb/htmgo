import { existsSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import { defineConfig } from "tsup";

export default defineConfig({
  format: ["esm"],
  entry: ["htmgo.ts"],
  outDir: "./../dist",
  async onSuccess() {
    // The minimal app serves static files directly and skips the CLI's asset copy.
    const example = "../../../examples/minimal-htmgo/public";
    if (existsSync(example)) {
      await copyFile("../dist/htmgo.js", `${example}/htmgo.js`);
    }
  },
  dts: false,
  shims: true,
  skipNodeModulesBundle: true,
  clean: false,
  target: "esnext",
  treeshake: true,
  platform: "browser",
  outExtension: () => {
    return {
      js: ".js",
    };
  },
  minify: true,
  bundle: true,
  splitting: true,
  // https://github.com/egoist/tsup/issues/619
  noExternal: [/(.*)/],
});

// Builds the whole site (code, styles, fonts, all 120 tests) into one file: index.html
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tmp = mkdtempSync(join(tmpdir(), "ielts-"));
const cssFile = join(tmp, "tailwind.css");
execFileSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "-i", "src/styles.css", "-o", cssFile], { stdio: "inherit" });

const common = { bundle: true, minify: true, write: false, logLevel: "warning" };
const js = await build({
  ...common,
  entryPoints: ["src/main.jsx"],
  jsx: "automatic",
  target: "es2020",
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "none",
});
const css = await build({ ...common, entryPoints: [cssFile], loader: { ".woff2": "dataurl" }, nodePaths: ["node_modules"] });
rmSync(tmp, { recursive: true });

// "</script" inside the bundle would end the inline script early.
const script = js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const html = readFileSync("src/template.html", "utf8")
  .replace("/*CSS*/", () => css.outputFiles[0].text)
  .replace("/*JS*/", () => script);
writeFileSync("index.html", html);
console.log(`index.html: ${(Buffer.byteLength(html) / 1e6).toFixed(2)} MB`);

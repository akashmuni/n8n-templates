// Writes samples/*.pdf with Chrome. Run: node make-pdfs.mjs
import { writeFileSync, mkdirSync } from "node:fs"; import { execFile } from "node:child_process"; import { promisify } from "node:util"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
import { samples, html } from "./samples.mjs";
const dir = fileURLToPath(new URL("samples/", import.meta.url)); mkdirSync(dir, { recursive: true }); const run = promisify(execFile);
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const one = async (s) => { const h = join(tmpdir(), s.file + ".html"); writeFileSync(h, html(s)); await run(chrome, ["--headless=new", `--user-data-dir=${join(tmpdir(), "inv-" + s.file)}`, "--no-pdf-header-footer", `--print-to-pdf=${dir}${s.file}.pdf`, pathToFileURL(h).href], { timeout: 40000 }); };
for (let i = 0; i < samples.length; i += 5) await Promise.all(samples.slice(i, i + 5).map(one));
console.log(samples.length + " samples written");

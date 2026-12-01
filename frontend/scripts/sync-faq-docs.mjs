#!/usr/bin/env node
/**
 * Generates docs/FAQ.md from the single source of truth at frontend/data/faq.json.
 * Usage:
 *   node scripts/sync-faq-docs.mjs          # Updates docs/FAQ.md
 *   node scripts/sync-faq-docs.mjs --check  # Exits non-zero if docs/FAQ.md is out of date
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(frontendDir, "..");

const faqJsonPath = path.join(frontendDir, "data", "faq.json");
const docsFaqPath = path.join(repoRoot, "docs", "FAQ.md");

function renderMarkdown(faqData) {
  const lines = [];
  lines.push("<!--");
  lines.push("  AUTO-GENERATED from frontend/data/faq.json by frontend/scripts/sync-faq-docs.mjs.");
  lines.push("  Do not edit docs/FAQ.md directly — update frontend/data/faq.json and run:");
  lines.push("    cd frontend && npm run sync:faq");
  lines.push("-->");
  lines.push("");
  lines.push(`# ${faqData.title}`);
  lines.push("");
  lines.push(faqData.description);
  lines.push("");
  lines.push(
    "> The in-app Help & FAQ section (`frontend/components/FAQ.tsx` and `/faq`) reads from the same source ([`frontend/data/faq.json`](../frontend/data/faq.json)) so documentation and UI answers stay synchronized."
  );
  lines.push("");
  lines.push("## Contents");
  lines.push("");

  for (const category of faqData.categories) {
    lines.push(`- **${category.title}**`);
    for (const item of category.items) {
      lines.push(`  - [${item.question}](#${item.id})`);
    }
  }

  lines.push("");
  lines.push("---");

  for (const category of faqData.categories) {
    lines.push("");
    lines.push(`## ${category.title}`);
    lines.push("");
    if (category.description) {
      lines.push(category.description);
      lines.push("");
    }

    for (const item of category.items) {
      lines.push(`<a id="${item.id}"></a>`);
      lines.push("");
      lines.push(`### ${item.question}`);
      lines.push("");
      lines.push(item.answer);
      lines.push("");

      if (Array.isArray(item.links) && item.links.length > 0) {
        const renderedLinks = item.links
          .map((link) => `[${link.label}](${link.docHref || link.appHref})`)
          .join(" • ");
        lines.push(`**Helpful links:** ${renderedLinks}`);
        lines.push("");
      }
    }

    lines.push("---");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

function main() {
  const checkOnly = process.argv.includes("--check");
  const raw = fs.readFileSync(faqJsonPath, "utf8");
  const faqData = JSON.parse(raw);
  const expectedContent = renderMarkdown(faqData);

  if (checkOnly) {
    if (!fs.existsSync(docsFaqPath)) {
      console.error("ERROR: docs/FAQ.md does not exist. Run `npm run sync:faq` in frontend/.");
      process.exit(1);
    }
    const actualContent = fs.readFileSync(docsFaqPath, "utf8");
    if (actualContent !== expectedContent) {
      console.error(
        "ERROR: docs/FAQ.md is out of sync with frontend/data/faq.json. Run `npm run sync:faq` in frontend/."
      );
      process.exit(1);
    }
    console.log("OK: docs/FAQ.md is synchronized with frontend/data/faq.json.");
    return;
  }

  fs.mkdirSync(path.dirname(docsFaqPath), { recursive: true });
  fs.writeFileSync(docsFaqPath, expectedContent, "utf8");
  console.log("Generated docs/FAQ.md from frontend/data/faq.json.");
}

main();

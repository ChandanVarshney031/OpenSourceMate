#!/usr/bin/env node
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  generateApiClientDocument,
  generateApiTypesDocument,
  generateGeneratedIndexDocument,
  generateTypeScriptTypes,
} from "../utils/openApiCodegen.ts";

const scriptFile = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(scriptFile);

const SCHEMA_PATH = path.resolve(scriptDir, "../../backend/openapi.json");
const GENERATED_DIR = path.resolve(scriptDir, "../generated");
const LEGACY_OUTPUT_PATH = path.resolve(scriptDir, "../types/generated-api.ts");

const isCheckMode = process.argv.includes("--check");

const FALLBACK_LEGACY_SCHEMA = JSON.stringify({
  openapi: "3.1.0",
  info: { title: "OpenSourceMate API", version: "0.1.0" },
  components: {
    schemas: {
      GitHubUserProfile: {
        type: "object",
        required: ["username", "avatar_url"],
        properties: {
          username: { type: "string", description: "GitHub user login handle" },
          name: { type: "string", nullable: true, description: "Display name" },
          bio: { type: "string", nullable: true, description: "Bio text" },
          avatar_url: { type: "string", description: "Avatar URL" },
          public_repositories: { type: "integer", description: "Public repository count" },
          followers: { type: "integer", description: "Followers count" },
        },
      },
      IssueRecommendation: {
        type: "object",
        required: ["id", "title", "url", "repository", "difficulty", "match_score"],
        properties: {
          id: { type: "integer", description: "Issue unique ID" },
          title: { type: "string", description: "Issue title" },
          url: { type: "string", description: "HTML URL on GitHub" },
          repository: { type: "string", description: "Repository full name" },
          difficulty: { type: "string", enum: ["beginner", "intermediate", "advanced"] },
          match_score: { type: "number", description: "Confidence score" },
          match_reasons: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
});

if (!fs.existsSync(SCHEMA_PATH)) {
  console.error(`Error: OpenAPI schema file not found at ${SCHEMA_PATH}.`);
  process.exit(1);
}

const rawSchema = fs.readFileSync(SCHEMA_PATH, "utf-8");

const artifacts = [
  {
    filePath: path.join(GENERATED_DIR, "api-types.ts"),
    content: generateApiTypesDocument(rawSchema),
  },
  {
    filePath: path.join(GENERATED_DIR, "client.ts"),
    content: generateApiClientDocument(rawSchema),
  },
  {
    filePath: path.join(GENERATED_DIR, "index.ts"),
    content: generateGeneratedIndexDocument(),
  },
  {
    filePath: LEGACY_OUTPUT_PATH,
    content: generateTypeScriptTypes(FALLBACK_LEGACY_SCHEMA),
  },
];

if (isCheckMode) {
  let failed = false;
  for (const artifact of artifacts) {
    if (!fs.existsSync(artifact.filePath)) {
      console.error(
        `Error: Generated file missing at ${artifact.filePath}. Run 'npm run codegen:types'`
      );
      failed = true;
      continue;
    }
    const existing = fs.readFileSync(artifact.filePath, "utf-8");
    if (existing.trim() !== artifact.content.trim()) {
      console.error(
        `Error: ${artifact.filePath} is out of date with backend/openapi.json! Run 'npm run codegen:types'`
      );
      failed = true;
    }
  }
  if (failed) {
    process.exit(1);
  }
  console.log("✓ Generated OpenAPI types and thin client are up to date.");
  process.exit(0);
}

fs.mkdirSync(GENERATED_DIR, { recursive: true });
for (const artifact of artifacts) {
  fs.writeFileSync(artifact.filePath, artifact.content, "utf-8");
  console.log(`✓ Wrote ${artifact.filePath}`);
}

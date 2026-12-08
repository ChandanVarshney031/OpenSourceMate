import {
  generateApiClientDocument,
  generateApiTypesDocument,
  generateTypeScriptTypes,
} from "../utils/openApiCodegen";
import { createGeneratedApiClient } from "../generated";
import type {
  GitHubUserProfile,
  IssueRecommendation,
} from "../types/generated-api";

describe("OpenAPI TypeScript Code Generation (#268)", () => {
  const sampleOpenApiSchema = {
    openapi: "3.1.0",
    components: {
      schemas: {
        RepositoryMetric: {
          type: "object",
          required: ["name", "stars"],
          properties: {
            name: { type: "string", description: "Repository identifier" },
            stars: { type: "integer", description: "Stargazers count" },
            is_fork: { type: "boolean" },
            language: { type: "string", nullable: true },
          },
        },
        DifficultyLevel: {
          type: "string",
          enum: ["beginner", "intermediate", "advanced"],
        },
      },
    },
  };

  it("generates correct TypeScript interface with typed properties and JSDoc comments", () => {
    const tsCode = generateTypeScriptTypes(sampleOpenApiSchema);

    expect(tsCode).toContain("export interface RepositoryMetric");
    expect(tsCode).toContain("name: string;");
    expect(tsCode).toContain("stars: number;");
    expect(tsCode).toContain("is_fork?: boolean;");
    expect(tsCode).toContain("language?: string | null;");
    expect(tsCode).toContain("/** Stargazers count */");
  });

  it("generates TypeScript union types for schema enums", () => {
    const tsCode = generateTypeScriptTypes(sampleOpenApiSchema);

    expect(tsCode).toContain(
      'export type DifficultyLevel = "beginner" | "intermediate" | "advanced";'
    );
  });

  it("exports strongly-typed GitHubUserProfile conforming to OpenAPI definition", () => {
    const mockProfile: GitHubUserProfile = {
      username: "octocat",
      avatar_url: "https://avatars.githubusercontent.com/u/583231",
      name: "The Octocat",
      bio: "Open source mascot",
      followers: 12000,
      public_repositories: 8,
    };

    expect(mockProfile.username).toBe("octocat");
    expect(mockProfile.followers).toBe(12000);
  });

  it("exports strongly-typed IssueRecommendation conforming to OpenAPI definition", () => {
    const mockRecommendation: IssueRecommendation = {
      id: 42,
      title: "Add typing tests",
      url: "https://github.com/octocat/repo/issues/42",
      repository: "octocat/repo",
      difficulty: "beginner",
      match_score: 98.5,
      match_reasons: ["Matched language skills"],
    };

    expect(mockRecommendation.id).toBe(42);
    expect(mockRecommendation.difficulty).toBe("beginner");
  });

  it("generates OpenAPI 3.1 anyOf nullable fields, ApiPaths, and thin client code", () => {
    const schemaWithPaths = {
      openapi: "3.1.0",
      paths: {
        "/api/v1/github/users/{username}": {
          get: {
            parameters: [
              { name: "username", in: "path", required: true, schema: { type: "string" } },
              { name: "refresh", in: "query", required: false, schema: { type: "boolean" } },
            ],
            responses: {
              "200": {
                description: "OK",
                content: {
                  "application/json": {
                    schema: { $ref: "#/components/schemas/UserSample" },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          UserSample: {
            type: "object",
            required: ["username"],
            properties: {
              username: { type: "string" },
              bio: { anyOf: [{ type: "string" }, { type: "null" }] },
            },
          },
        },
      },
    };

    const apiTypes = generateApiTypesDocument(schemaWithPaths);
    const clientCode = generateApiClientDocument(schemaWithPaths);

    expect(apiTypes).toContain("bio?: string | null;");
    expect(apiTypes).toContain('"/api/v1/github/users/{username}":');
    expect(clientCode).toContain("export function createGeneratedApiClient(");
    expect(clientCode).toContain("getApiV1GithubUsersByUsername(");
  });

  it("executes migrated endpoints cleanly through the committed generated client", async () => {
    const calls: Array<{ endpoint: string; method?: string }> = [];
    const client = createGeneratedApiClient(
      async <T>(endpoint: string, init?: { method?: string }) => {
        calls.push({ endpoint, method: init?.method });
        return {
          status: "healthy",
          service: "OpenSourceMate API",
          version: "0.1.0",
        } as unknown as T;
      },
      { v1Prefix: "/api" }
    );

    const health = await client.getApiHealth();
    expect(health.status).toBe("healthy");
    expect(calls[0]).toEqual({ endpoint: "/api/health", method: "GET" });

    await client.getApiV1GithubUsersByUsername({
      path: { username: "octocat" },
      query: { refresh: true },
    });
    expect(calls[1]).toEqual({
      endpoint: "/api/github/users/octocat?refresh=true",
      method: "GET",
    });
  });
});

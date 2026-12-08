/**
 * OpenAPI 3.1 to TypeScript Types & Thin Client Generator (Issues #268, #526).
 */

export interface OpenApiPropertySchema {
  type?: string;
  description?: string;
  nullable?: boolean;
  enum?: string[];
  $ref?: string;
  items?: OpenApiPropertySchema;
  properties?: Record<string, OpenApiPropertySchema>;
  required?: string[];
  anyOf?: OpenApiPropertySchema[];
  oneOf?: OpenApiPropertySchema[];
  allOf?: OpenApiPropertySchema[];
  additionalProperties?: boolean | OpenApiPropertySchema;
}

export interface OpenApiComponentSchema {
  type?: string;
  description?: string;
  properties?: Record<string, OpenApiPropertySchema>;
  required?: string[];
  enum?: string[];
}

export interface OpenApiParameter {
  name: string;
  in: string;
  required?: boolean;
  schema?: OpenApiPropertySchema;
  description?: string;
}

export interface OpenApiMediaContent {
  schema?: OpenApiPropertySchema;
}

export interface OpenApiResponseObject {
  description?: string;
  content?: Record<string, OpenApiMediaContent>;
}

export interface OpenApiOperation {
  summary?: string;
  description?: string;
  parameters?: OpenApiParameter[];
  requestBody?: {
    required?: boolean;
    content?: Record<string, OpenApiMediaContent>;
  };
  responses?: Record<string, OpenApiResponseObject>;
}

export interface OpenApiSpec {
  openapi?: string;
  info?: {
    title?: string;
    version?: string;
  };
  paths?: Record<string, Record<string, OpenApiOperation>>;
  components?: {
    schemas?: Record<string, OpenApiComponentSchema>;
  };
}

const HTTP_METHODS = new Set([
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
]);

function uniqueTypes(types: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of types) {
    if (!seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

export function parseType(
  schema?: OpenApiPropertySchema,
  components?: Record<string, OpenApiComponentSchema>
): string {
  if (!schema) return "unknown";

  if (schema.$ref) {
    const refName = schema.$ref.split("/").pop();
    return refName || "unknown";
  }

  if (schema.anyOf && schema.anyOf.length > 0) {
    const variants = uniqueTypes(schema.anyOf.map((item) => parseType(item, components)));
    return variants.join(" | ");
  }

  if (schema.oneOf && schema.oneOf.length > 0) {
    const variants = uniqueTypes(schema.oneOf.map((item) => parseType(item, components)));
    return variants.join(" | ");
  }

  if (schema.allOf && schema.allOf.length > 0) {
    const parts = uniqueTypes(schema.allOf.map((item) => parseType(item, components)));
    return parts.join(" & ");
  }

  if (schema.enum) {
    return schema.enum.map((val) => JSON.stringify(val)).join(" | ");
  }

  if (schema.type === "null") {
    return "null";
  }

  if (schema.type === "string") {
    return "string";
  }

  if (schema.type === "integer" || schema.type === "number") {
    return "number";
  }

  if (schema.type === "boolean") {
    return "boolean";
  }

  if (schema.type === "array") {
    const itemType = parseType(schema.items, components);
    return itemType.includes(" | ") ? `(${itemType})[]` : `${itemType}[]`;
  }

  if (schema.type === "object" || schema.properties || schema.additionalProperties) {
    if (schema.properties) {
      const props = Object.entries(schema.properties).map(([propName, propSchema]) => {
        const isRequired = schema.required && schema.required.includes(propName);
        let propType = parseType(propSchema, components);
        if (propSchema.nullable && !propType.includes("null")) {
          propType = `${propType} | null`;
        }
        const opt = isRequired ? "" : "?";
        return `  ${propName}${opt}: ${propType};`;
      });
      return `{\n${props.join("\n")}\n}`;
    }
    if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
      return `Record<string, ${parseType(schema.additionalProperties, components)}>`;
    }
    return "Record<string, unknown>";
  }

  return "unknown";
}

function renderSchemasBlock(
  components: Record<string, OpenApiComponentSchema>,
  sortKeys: boolean
): string {
  const entries = sortKeys
    ? Object.entries(components).sort(([a], [b]) => a.localeCompare(b))
    : Object.entries(components);

  let output = "";
  for (const [name, def] of entries) {
    if (def.description) {
      output += `/**\n * ${def.description}\n */\n`;
    }

    if (def.enum) {
      output += `export type ${name} = ${def.enum.map((e) => JSON.stringify(e)).join(" | ")};\n\n`;
      continue;
    }

    output += `export interface ${name} {\n`;
    const props = def.properties || {};
    const required = def.required || [];
    const propEntries = sortKeys
      ? Object.entries(props).sort(([a], [b]) => a.localeCompare(b))
      : Object.entries(props);

    for (const [propName, propSchema] of propEntries) {
      const isRequired = required.includes(propName);
      const isNullable = propSchema.nullable;
      let propType = parseType(propSchema, components);

      if (isNullable && !propType.includes("null")) {
        propType = `${propType} | null`;
      }

      if (propSchema.description) {
        output += `  /** ${propSchema.description} */\n`;
      }
      output += `  ${propName}${isRequired ? "" : "?"}: ${propType};\n`;
    }

    output += `}\n\n`;
  }
  return output;
}

export function generateTypeScriptTypes(schemaInput: string | OpenApiSpec): string {
  const schema: OpenApiSpec =
    typeof schemaInput === "string" ? (JSON.parse(schemaInput) as OpenApiSpec) : schemaInput;
  const components = schema.components?.schemas || {};

  const header = `/**
 * AUTO-GENERATED FILE - DO NOT EDIT MANUALLY
 * Generated from OpenAPI Specification (Issue #268)
 * Run: npm run codegen:types
 */

`;

  return header + renderSchemasBlock(components, false);
}

function toPascalSegment(segment: string): string {
  if (segment.startsWith("{") && segment.endsWith("}")) {
    const inner = segment.slice(1, -1);
    return (
      "By" +
      inner
        .split(/[^a-zA-Z0-9]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join("")
    );
  }
  return segment
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function toOperationMethodName(method: string, routePath: string): string {
  const segments = routePath.split("/").filter(Boolean).map(toPascalSegment).join("");
  return `${method.toLowerCase()}${segments}`;
}

function operationResponseType(
  operation: OpenApiOperation,
  components: Record<string, OpenApiComponentSchema>
): string {
  const schema = operation.responses?.["200"]?.content?.["application/json"]?.schema;
  if (!schema || (Object.keys(schema).length === 0 && !schema.$ref)) {
    return "Record<string, unknown>";
  }
  return parseType(schema, components);
}

function operationBodyType(
  operation: OpenApiOperation,
  components: Record<string, OpenApiComponentSchema>
): string | null {
  const schema = operation.requestBody?.content?.["application/json"]?.schema;
  if (!schema) return null;
  return parseType(schema, components);
}

export function generateApiTypesDocument(schemaInput: string | OpenApiSpec): string {
  const schema: OpenApiSpec =
    typeof schemaInput === "string" ? (JSON.parse(schemaInput) as OpenApiSpec) : schemaInput;
  const components = schema.components?.schemas || {};
  const paths = schema.paths || {};
  const schemaNames = Object.keys(components).sort((a, b) => a.localeCompare(b));

  const lines: string[] = [
    "/**",
    " * AUTO-GENERATED FILE - DO NOT EDIT MANUALLY",
    " * Generated from OpenAPI Specification (Issue #526)",
    " * Run: npm run codegen:types",
    " */",
    "",
    renderSchemasBlock(components, true).trimEnd(),
    "",
    "export interface ApiComponents {",
    "  schemas: {",
  ];

  for (const name of schemaNames) {
    lines.push(`    ${name}: ${name};`);
  }

  lines.push("  };", "}", "", "export interface ApiPaths {");

  for (const routePath of Object.keys(paths).sort((a, b) => a.localeCompare(b))) {
    const pathItem = paths[routePath] || {};
    const methods = Object.keys(pathItem)
      .filter((m) => HTTP_METHODS.has(m.toLowerCase()))
      .sort((a, b) => a.localeCompare(b));
    if (methods.length === 0) continue;

    lines.push(`  ${JSON.stringify(routePath)}: {`);
    for (const method of methods) {
      const op = pathItem[method];
      if (!op) continue;
      const params = (op.parameters || []).filter((p) => p.in === "path" || p.in === "query");
      const pathParams = params.filter((p) => p.in === "path");
      const queryParams = params.filter((p) => p.in === "query");
      const bodyType = operationBodyType(op, components);
      const responseType = operationResponseType(op, components);

      lines.push(`    ${method.toLowerCase()}: {`);
      if (pathParams.length > 0) {
        lines.push("      path: {");
        for (const p of pathParams) {
          lines.push(`        ${p.name}: ${parseType(p.schema, components)};`);
        }
        lines.push("      };");
      }
      if (queryParams.length > 0) {
        lines.push("      query: {");
        for (const p of queryParams) {
          lines.push(
            `        ${p.name}${p.required ? "" : "?"}: ${parseType(p.schema, components)};`
          );
        }
        lines.push("      };");
      }
      if (bodyType) {
        lines.push(`      body: ${bodyType};`);
      }
      lines.push(`      response: ${responseType};`);
      lines.push("    };");
    }
    lines.push("  };");
  }

  lines.push("}", "");
  return lines.join("\n");
}

export function generateApiClientDocument(schemaInput: string | OpenApiSpec): string {
  const schema: OpenApiSpec =
    typeof schemaInput === "string" ? (JSON.parse(schemaInput) as OpenApiSpec) : schemaInput;
  const components = schema.components?.schemas || {};
  const paths = schema.paths || {};
  const candidateNames = Object.keys(components).sort((a, b) => a.localeCompare(b));

  const bodyLines: string[] = [
    "export interface GeneratedRequestOptions {",
    "  method?: string;",
    "  headers?: Record<string, string>;",
    "  body?: string;",
    "  signal?: AbortSignal;",
    "}",
    "",
    "export type ApiRequestExecutor = <T>(",
    "  endpoint: string,",
    "  options?: GeneratedRequestOptions",
    ") => Promise<T>;",
    "",
    "export interface GeneratedClientConfig {",
    '  /** Override "/api/v1" route prefix (e.g. "/api" for legacy-compatible paths). */',
    "  v1Prefix?: string;",
    "}",
    "",
    "function normalizeV1Path(routePath: string, v1Prefix: string): string {",
    '  if (routePath === "/api/v1") return v1Prefix;',
    '  if (routePath.startsWith("/api/v1/")) {',
    '    return `${v1Prefix}${routePath.slice("/api/v1".length)}`;',
    "  }",
    "  return routePath;",
    "}",
    "",
    "function buildQueryString(params?: Record<string, unknown>): string {",
    '  if (!params) return "";',
    "  const search = new URLSearchParams();",
    "  for (const [key, value] of Object.entries(params)) {",
    "    if (value === undefined || value === null) continue;",
    "    if (Array.isArray(value)) {",
    "      if (value.length === 0) {",
    '        search.append(key, "");',
    "      } else {",
    "        for (const item of value) {",
    "          if (item !== undefined && item !== null) {",
    "            search.append(key, String(item));",
    "          }",
    "        }",
    "      }",
    "    } else {",
    "      search.append(key, String(value));",
    "    }",
    "  }",
    "  const qs = search.toString();",
    '  return qs ? `?${qs}` : "";',
    "}",
    "",
    "export function createGeneratedApiClient(",
    "  execute: ApiRequestExecutor,",
    "  config: GeneratedClientConfig = {}",
    ") {",
    '  const v1Prefix = (config.v1Prefix ?? "/api/v1").replace(/\\/+$/, "");',
    "",
    "  return {",
  ];

  for (const routePath of Object.keys(paths).sort((a, b) => a.localeCompare(b))) {
    const pathItem = paths[routePath] || {};
    const methods = Object.keys(pathItem)
      .filter((m) => HTTP_METHODS.has(m.toLowerCase()))
      .sort((a, b) => a.localeCompare(b));

    for (const method of methods) {
      const op = pathItem[method];
      if (!op) continue;
      const fnName = toOperationMethodName(method, routePath);
      const params = op.parameters || [];
      const pathParams = params.filter((p) => p.in === "path");
      const queryParams = params.filter((p) => p.in === "query");
      const hasRequiredQuery = queryParams.some((p) => Boolean(p.required));
      const bodyType = operationBodyType(op, components);
      const responseType = operationResponseType(op, components);

      const argFields: string[] = [];
      if (pathParams.length > 0) {
        const pathFields = pathParams
          .map((p) => `${p.name}: ${parseType(p.schema, components)}`)
          .join("; ");
        argFields.push(`path: { ${pathFields} }`);
      }
      if (queryParams.length > 0) {
        const queryFields = queryParams
          .map((p) => `${p.name}${p.required ? "" : "?"}: ${parseType(p.schema, components)}`)
          .join("; ");
        argFields.push(`query${hasRequiredQuery ? "" : "?"}: { ${queryFields} }`);
      }
      if (bodyType) {
        argFields.push(`body: ${bodyType}`);
      }
      argFields.push("signal?: AbortSignal");

      const argsRequired = pathParams.length > 0 || hasRequiredQuery || Boolean(bodyType);
      const paramList = `options: { ${argFields.join("; ")} }${argsRequired ? "" : " = {}"}`;

      let resolvedTemplate = routePath;
      for (const p of pathParams) {
        resolvedTemplate = resolvedTemplate.replace(
          `{${p.name}}`,
          `\${encodeURIComponent(String(options.path.${p.name}))}`
        );
      }
      const queryCall = queryParams.length > 0 ? "${buildQueryString(options.query)}" : "";
      const pathArg = routePath.includes("{") ? `\`${resolvedTemplate}\`` : JSON.stringify(routePath);
      const urlExpr = `\`\${normalizeV1Path(${pathArg}, v1Prefix)}${queryCall}\``;

      bodyLines.push(`    ${fnName}(${paramList}): Promise<${responseType}> {`);
      if (bodyType) {
        bodyLines.push(`      return execute<${responseType}>(${urlExpr}, {`);
        bodyLines.push(`        method: ${JSON.stringify(method.toUpperCase())},`);
        bodyLines.push('        headers: { "Content-Type": "application/json" },');
        bodyLines.push("        body: JSON.stringify(options.body),");
        bodyLines.push("        signal: options.signal,");
        bodyLines.push("      });");
      } else {
        bodyLines.push(`      return execute<${responseType}>(${urlExpr}, {`);
        bodyLines.push(`        method: ${JSON.stringify(method.toUpperCase())},`);
        bodyLines.push("        signal: options.signal,");
        bodyLines.push("      });");
      }
      bodyLines.push("    },");
    }
  }

  bodyLines.push("  };", "}", "");
  const bodyText = bodyLines.join("\n");
  const usedImports = candidateNames.filter((name) => new RegExp(`\\b${name}\\b`).test(bodyText));

  const headerLines: string[] = [
    "/**",
    " * AUTO-GENERATED FILE - DO NOT EDIT MANUALLY",
    " * Generated thin API client from backend OpenAPI schema (Issue #526)",
    " * Run: npm run codegen:types",
    " */",
    "",
  ];
  if (usedImports.length > 0) {
    headerLines.push("import type {");
    for (const name of usedImports) {
      headerLines.push(`  ${name},`);
    }
    headerLines.push('} from "./api-types";', "");
  }

  return headerLines.join("\n") + bodyText;
}

export function generateGeneratedIndexDocument(): string {
  return [
    "/**",
    " * AUTO-GENERATED FILE - DO NOT EDIT MANUALLY",
    " * Run: npm run codegen:types",
    " */",
    "",
    'export * from "./api-types";',
    'export * from "./client";',
    "",
  ].join("\n");
}

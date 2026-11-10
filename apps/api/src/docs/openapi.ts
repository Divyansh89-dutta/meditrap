import type { ZodTypeAny } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { endpoints, type Endpoint } from "./catalog.js";

type Json = Record<string, unknown>;
export const toJsonSchema = (z: ZodTypeAny): Json => {
  const { $schema: _s, ...rest } = zodToJsonSchema(z, { target: "openApi3", $refStrategy: "none" }) as Json;
  return rest;
};

const pathParams = (p: string) => [...p.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);

function parametersOf(e: Endpoint) {
  const params: Json[] = pathParams(e.path).map((name) => ({ name, in: "path", required: true, schema: { type: "string" } }));
  if (e.query) {
    const js = toJsonSchema(e.query) as { properties?: Record<string, Json>; required?: string[] };
    for (const [name, schema] of Object.entries(js.properties ?? {}))
      params.push({ name, in: "query", required: js.required?.includes(name) ?? false, schema });
  }
  return params;
}

function bodyOf(e: Endpoint) {
  if (!e.body) return undefined;
  const schema = toJsonSchema(e.body);
  if (e.files?.length) {
    const props = { ...((schema.properties as Record<string, Json>) ?? {}), ...Object.fromEntries(e.files.map((f) => [f, { type: "string", format: "binary" }])) };
    return { required: true, content: { "multipart/form-data": { schema: { ...schema, properties: props } } } };
  }
  return { required: true, content: { "application/json": { schema, ...(e.example !== undefined && { example: e.example }) } } };
}

const errorRef = (description: string) => ({ description, content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } });

function operationOf(e: Endpoint) {
  const secured = e.access !== "public";
  const roles = Array.isArray(e.access) ? `Roles: ${e.access.join(", ")}.` : e.access === "any" ? "Any signed-in role." : "Public.";
  const gate = secured && e.gated ? " Requires an active trial or paid subscription (else 403 with `code`)." : "";
  return {
    tags: [e.tag],
    summary: e.summary,
    description: [roles + gate, e.note].filter(Boolean).join("\n\n"),
    ...(secured && { security: [{ bearerAuth: [] }] }),
    parameters: parametersOf(e),
    requestBody: bodyOf(e),
    responses: {
      "200": { description: "Success" },
      ...(e.method === "post" && { "201": { description: "Created" } }),
      "400": errorRef("Validation error"),
      ...(secured && { "401": errorRef("Missing or invalid token") }),
      ...(secured && { "403": errorRef("Forbidden, or subscription/verification required") }),
      "404": errorRef("Not found"),
      "429": errorRef("Rate limited"),
    },
  };
}

function build() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const e of endpoints) (paths[e.path] ??= {})[e.method] = operationOf(e);
  paths["/health"] = undefined as never; // health lives outside /api, documented in info
  delete paths["/health"];
  return {
    openapi: "3.0.3",
    info: {
      title: "Meditrap API",
      version: "0.1.0",
      description:
        "Pharma supply marketplace API. All routes are under `/api`; `GET /health` (outside `/api`) is the liveness/DB check.\n\n" +
        "Auth: `POST /auth/login` returns an access token (15 min) and a single-use refresh token (7 d). Send `Authorization: Bearer <accessToken>`.\n\n" +
        "Errors always look like `{ success:false, message, code?, errors? }`. Lists return `{ success, data, page, limit, total, pages }`.",
    },
    servers: [{ url: "/api", description: "This server" }],
    tags: [...new Set(endpoints.map((e) => e.tag))].map((name) => ({ name })),
    components: {
      securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
      schemas: {
        Error: {
          type: "object",
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string" },
            code: { type: "string", example: "validation_error" },
            errors: { type: "array", items: { type: "object", properties: { field: { type: "string" }, message: { type: "string" } } } },
          },
          required: ["success", "message"],
        },
      },
    },
    paths,
  };
}

export const openApiDocument = build();

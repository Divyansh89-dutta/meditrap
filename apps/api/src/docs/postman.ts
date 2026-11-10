import { endpoints, type Endpoint } from "./catalog.js";
import { toJsonSchema } from "./openapi.js";

type Json = Record<string, unknown>;

const SAMPLES: Record<string, unknown> = {
  email: "owner@example.com", password: "Passw0rd!x", newPassword: "NewPassw0rd!x", role: "medical_owner",
  medicalName: "City Pharmacy", ownerName: "A. Sharma", address: "12 Main Street, Pune", contactNo: "9876543210",
  contact: "9876543210", phone: "9876543210", drugLicenseNo: "MH-PUN-12345", fullName: "Asha Kumar", name: "Paracetamol 500",
  refreshToken: "{{refreshToken}}", token: "{{resetToken}}", planKey: "monthly", text: "Hello", city: "Pune", state: "Maharashtra",
  licenseNumber: "LIC-12345", title: "Title", message: "Message", note: "optional note", qty: 10, quantity: 2,
  razorpay_order_id: "{{orderId}}", razorpay_payment_id: "pay_xxx", razorpay_signature: "{{signature}}",
  workForType: "stockist", workForId: "{{workplaceId}}", stockistId: "{{stockistId}}", status: "accepted",
};

function sample(schema: Json, key = ""): unknown {
  if (key in SAMPLES) return SAMPLES[key];
  if (Array.isArray(schema.enum)) return schema.enum[0];
  switch (schema.type) {
    case "object": {
      const props = (schema.properties ?? {}) as Record<string, Json>;
      const req = new Set((schema.required as string[]) ?? []);
      return Object.fromEntries(Object.entries(props).filter(([k]) => req.has(k)).map(([k, v]) => [k, sample(v, k)]));
    }
    case "array": return [sample((schema.items ?? {}) as Json, key.replace(/s$/, ""))];
    case "integer": case "number": return 1;
    case "boolean": return true;
    default: return schema.format === "date-time" ? new Date().toISOString() : "string";
  }
}

const SAVE_TOKENS = [
  "const j = pm.response.json();",
  "if (j.accessToken) pm.collectionVariables.set('accessToken', j.accessToken);",
  "if (j.refreshToken) pm.collectionVariables.set('refreshToken', j.refreshToken);",
];
const SAVE_ORDER = ["const j = pm.response.json();", "if (j.orderId) pm.collectionVariables.set('orderId', j.orderId);"];

function item(e: Endpoint) {
  const segments = `/api${e.path}`.split("/").filter(Boolean).map((s) => s.replace(/\{(\w+)\}/, ":$1"));
  const query = e.query
    ? Object.entries((toJsonSchema(e.query).properties ?? {}) as Record<string, Json>).map(([key, v]) => ({ key, value: String(sample(v, key)), disabled: true }))
    : [];
  const variable = [...e.path.matchAll(/\{(\w+)\}/g)].map((m) => ({ key: m[1], value: `{{${m[1] === "id" ? "id" : m[1]}}}` }));
  const body = e.files?.length
    ? { mode: "formdata", formdata: [
        ...Object.entries(((toJsonSchema(e.body!).properties ?? {}) as Record<string, Json>)).map(([key, v]) => ({ key, value: String(sample(v, key)), type: "text" })),
        ...e.files.map((key) => ({ key, type: "file", src: [] })),
      ] }
    : e.body
      ? { mode: "raw", raw: JSON.stringify(e.example ?? sample(toJsonSchema(e.body)), null, 2), options: { raw: { language: "json" } } }
      : undefined;
  const script =
    e.path === "/auth/login" || e.path === "/auth/refresh" ? SAVE_TOKENS : e.path === "/payment/create-order" ? SAVE_ORDER : undefined;
  return {
    name: e.summary,
    ...(script && { event: [{ listen: "test", script: { type: "text/javascript", exec: script } }] }),
    request: {
      method: e.method.toUpperCase(),
      header: e.files?.length ? [] : [{ key: "Content-Type", value: "application/json" }],
      ...(e.access === "public" ? { auth: { type: "noauth" } } : {}),
      url: { raw: `{{baseUrl}}/${segments.join("/")}`, host: ["{{baseUrl}}"], path: segments, query, variable },
      ...(body && { body }),
      description: [Array.isArray(e.access) ? `Roles: ${e.access.join(", ")}` : e.access === "any" ? "Any signed-in role" : "Public", e.note].filter(Boolean).join("\n\n"),
    },
  };
}

export function buildPostman() {
  const tags = [...new Set(endpoints.map((e) => e.tag))];
  return {
    info: {
      name: "Meditrap v2 API",
      description: "Generated from src/docs/catalog.ts (`npm run docs:generate`). Run Auth > Sign in first; the token is stored in {{accessToken}}.",
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    auth: { type: "bearer", bearer: [{ key: "token", value: "{{accessToken}}", type: "string" }] },
    variable: ["baseUrl:http://localhost:5000", "accessToken:", "refreshToken:", "id:", "orderId:", "stockistId:", "demandId:", "supplierDemandId:", "userId:", "workplaceId:"].map((kv) => {
      const [key, ...v] = kv.split(":");
      return { key, value: v.join(":") };
    }),
    item: tags.map((name) => ({ name, item: endpoints.filter((e) => e.tag === name).map(item) })),
  };
}

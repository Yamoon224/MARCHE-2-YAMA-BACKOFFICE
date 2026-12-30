/**
 * Liste blanche des routes de l'API accessibles depuis le navigateur du personnel via le relais.
 * Les routes d'authentification (qui renvoient un jeton) et les webhooks n'en font volontairement pas partie.
 * Le serveur applique de toute façon les droits par rôle : cette liste ne fait que réduire la surface exposée.
 */
const ALLOWED_PREFIXES = [
  "api/v1/orders",
  "api/v1/payments",
  "api/v1/products",
  "api/v1/catalog",
  "api/v1/delivery",
  "api/v1/fulfillment",
  "api/v1/claims",
  "api/v1/inventory",
  "api/v1/accounting",
  "api/v1/auth/me",
  "api/v1/auth/change-password",
  "api/v1/staff",
  "api/v1/roles",
  "api/v1/customers",
  "api/v1/promotions",
  "api/v1/audit",
  "api/v1/reports",
  "api/v1/event-requests",
];

const FORWARDED_REQUEST_HEADERS = ["content-type", "accept", "idempotency-key"];

export function isAllowedPath(segments: string[]): boolean {
  if (segments.some((s) => s === ".." || s === "." || s.includes("\\") || s === "")) return false;

  const path = segments.join("/");

  return ALLOWED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

export function buildUpstreamHeaders(incoming: Headers, token: string | null): Headers {
  const headers = new Headers();

  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = incoming.get(name);
    if (value) headers.set(name, value);
  }

  headers.set("Accept", headers.get("accept") ?? "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  return headers;
}

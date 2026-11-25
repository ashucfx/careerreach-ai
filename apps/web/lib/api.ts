export const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000")
  .replace(/\/$/, "");

function formatErrorDetail(detail: unknown): string {
  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    const messages = detail.flatMap((item: unknown) => {
      if (typeof item !== "object" || item === null) return [];
      const error = item as { loc?: unknown; msg?: unknown; type?: unknown };
      if (typeof error.msg !== "string") return [];

      const location = Array.isArray(error.loc)
        ? error.loc.filter((part) => !["body", "query", "path"].includes(String(part))).map(String)
        : [];
      const field = location.at(-1);
      if (field === "password" && ["string_too_short", "too_short"].includes(String(error.type))) {
        return ["Password must be at least 15 characters."];
      }
      if (field === "email" && error.type === "value_error") {
        return ["Enter a valid email address."];
      }

      const label = field ? `${field.replaceAll("_", " ")}: ` : "";
      return [`${label}${error.msg}`];
    });
    if (messages.length > 0) return messages.join(" ");
  }

  if (typeof detail === "object" && detail !== null && "msg" in detail) {
    const message = (detail as { msg?: unknown }).msg;
    if (typeof message === "string") return message;
  }

  return "The request was not accepted. Check the fields and try again.";
}

export async function apiRequest<T>(
  path: string,
  token: string | null,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (
    init.body !== undefined &&
    !(init.body instanceof FormData) &&
    !headers.has("content-type")
  ) {
    headers.set("content-type", "application/json");
  }
  if (token) headers.set("authorization", `Bearer ${token}`);
  const response = await fetch(`${apiBaseUrl}/api/v1${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const detail = typeof payload === "object" && payload !== null && "detail" in payload
      ? formatErrorDetail(payload.detail)
      : `Request failed (${response.status}).`;
    throw new Error(detail);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

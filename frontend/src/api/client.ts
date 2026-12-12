export type FieldErrors = Record<string, string[]>;

/** Status used for requests that never got an HTTP response. */
export const NETWORK_ERROR_STATUS = 0;

/** Any failed API call: an HTTP error status, a network failure or an unreadable response. */
export class ApiError extends Error {
  override readonly name = "ApiError";
  readonly status: number;
  /** DRF validation errors by field; empty if the response had none. */
  readonly fieldErrors: FieldErrors;

  constructor(message: string, status: number, fieldErrors: FieldErrors = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

/**
 * Typed fetch wrapper. Resolves with the JSON body (undefined for 204) or throws an ApiError.
 * An abort is rethrown unchanged, so that TanStack Query recognises its own cancellations.
 */
export async function request<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, signal } = options;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? null : JSON.stringify(body),
      signal: signal ?? null,
    });
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    throw new ApiError(
      "Can't reach the server. Check your connection and try again.",
      NETWORK_ERROR_STATUS,
    );
  }

  if (!response.ok) {
    throw await toApiError(response);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  try {
    // The one place where a response is trusted to match the contract in CLAUDE.md §7.
    return (await response.json()) as T;
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    throw new ApiError("The server sent an unreadable response.", response.status);
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined; // Not JSON, e.g. nginx's HTML page for a 502.
  }

  const fieldErrors: FieldErrors = {};
  let detail: string | undefined;
  if (isRecord(body)) {
    for (const [key, value] of Object.entries(body)) {
      if (key === "detail" && typeof value === "string") {
        detail = value;
      } else if (isStringArray(value)) {
        fieldErrors[key] = value;
      }
    }
  }

  const message =
    detail ??
    fieldErrors["non_field_errors"]?.[0] ??
    Object.values(fieldErrors)[0]?.[0] ??
    defaultMessage(response.status);
  return new ApiError(message, response.status, fieldErrors);
}

function defaultMessage(status: number): string {
  return status >= 500
    ? `The server had a problem (error ${status}). Try again in a moment.`
    : `The request failed (error ${status}).`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

import type { ApiErrorBody, ApiSuccess, ProblemDetails } from "@freshcast/shared";

// Two clients during the migration (ADR-023 Consequences): `apiFetch` reads
// the Legacy API's { data } / { error } envelope, and `apiRequest` reads the
// API's unwrapped resources and Problem Details. A hook moves from one to the
// other when its domain is switched in `api-switchboard.ts`. `apiFetch` goes
// in Stage 5.

/** Thrown for non-2xx API responses; carries the envelope's error fields. */
export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

type ApiFetchOptions = {
  /** Message to use when the response carries no error message. */
  fallbackMessage?: string;
};

async function request<T, M extends Record<string, unknown>>(
  url: string,
  init: RequestInit | undefined,
  options: ApiFetchOptions
): Promise<ApiSuccess<T, M>> {
  const res = await fetch(url, init);
  const body: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    const error = (body as ApiErrorBody | null)?.error;
    throw new ApiRequestError(
      error?.message || options.fallbackMessage || `Request failed (${res.status})`,
      res.status,
      error?.code,
      error?.details
    );
  }

  return body as ApiSuccess<T, M>;
}

/** Calls a JSON API route and returns the envelope's `data`. */
export async function apiFetch<T>(
  url: string,
  init?: RequestInit,
  options: ApiFetchOptions = {}
): Promise<T> {
  return (await request<T, Record<string, unknown>>(url, init, options)).data;
}

/** Like `apiFetch`, but also returns the envelope's `meta` (e.g. pagination). */
export async function apiFetchWithMeta<T, M extends Record<string, unknown>>(
  url: string,
  init?: RequestInit,
  options: ApiFetchOptions = {}
): Promise<{ data: T; meta: M }> {
  const body = await request<T, M>(url, init, options);
  return { data: body.data, meta: body.meta as M };
}

/**
 * Calls an `/api/*` path the switchboard sends to the API, and returns the
 * response body as-is (`undefined` for 204).
 *
 * Errors are Problem Details: `message` is the `detail`, `code` the `code`,
 * and a validation error's field messages are in `details.errors`. The App's
 * own proxy still answers a missing session with the Legacy `{ error }`
 * body before the request reaches the API, so that shape is read too.
 */
export async function apiRequest<T>(
  url: string,
  init?: RequestInit,
  options: ApiFetchOptions = {}
): Promise<T> {
  const res = await fetch(url, init);
  if (res.status === 204) return undefined as T;
  const body: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    const problem = body as (Partial<ProblemDetails> & Partial<ApiErrorBody>) | null;
    const legacy = problem?.error;
    throw new ApiRequestError(
      problem?.detail || legacy?.message || options.fallbackMessage || `Request failed (${res.status})`,
      res.status,
      problem?.code ?? legacy?.code,
      problem?.errors ? { errors: problem.errors } : legacy?.details
    );
  }

  return body as T;
}

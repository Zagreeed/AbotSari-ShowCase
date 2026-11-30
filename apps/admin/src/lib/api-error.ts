/** A non-2xx answer from the API. `status` 0 means the request never got an answer (network, timeout). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fieldErrors: Record<string, string[]> = {},
    /** Seconds from a 429's Retry-After header, when the browser can read it. */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** The first message for a field, as the API worded it. */
  field(name: string): string | undefined {
    return this.fieldErrors[name]?.[0];
  }
}

export const NETWORK_MESSAGE =
  "Couldn't reach AbotSari. Check your connection and try again.";

/** Builds the error from the body openapi-fetch already parsed (the response body can only be read once). */
export function toApiError(response: Response, body: unknown): ApiError {
  const parsed = (body && typeof body === 'object' ? body : {}) as {
    message?: unknown;
    errors?: unknown;
  };
  const retry = Number(response.headers.get('Retry-After'));
  return new ApiError(
    response.status,
    typeof parsed.message === 'string'
      ? parsed.message
      : `The server answered ${response.status}.`,
    parsed.errors && typeof parsed.errors === 'object'
      ? (parsed.errors as Record<string, string[]>)
      : {},
    Number.isFinite(retry) && retry > 0 ? retry : null,
  );
}

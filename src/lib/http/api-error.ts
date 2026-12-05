/**
 * Typed API error that all network errors are mapped to.
 * Provides a uniform interface for consumers regardless of
 * whether the error came from a 422, 500, network timeout, etc.
 */
/** Codes of the BFF relay when the API did not answer in time, or could not be reached. */
const RELAY_UNANSWERED = ["UPSTREAM_TIMEOUT", "UPSTREAM_UNAVAILABLE"];

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly errors: Record<string, string[]>;
  public readonly requestId: string | null;
  /** HTTP method of the request that failed; null when the error was not built from a request. */
  public readonly method: string | null;

  constructor(opts: {
    message: string;
    status: number;
    code?: string;
    errors?: Record<string, string[]>;
    requestId?: string | null;
    method?: string | null;
  }) {
    super(opts.message);
    this.name = "ApiError";
    this.status = opts.status;
    this.code = opts.code ?? "UNKNOWN";
    this.errors = opts.errors ?? {};
    this.requestId = opts.requestId ?? null;
    this.method = opts.method ? opts.method.toUpperCase() : null;
  }

  /**
   * A change was sent, and no answer says what became of it: the browser
   * stopped waiting, the network dropped, or the relay timed out or lost the
   * API (502/504). The server may well have recorded it. Such a failure must
   * never be worded as « nothing was saved ».
   */
  get isOutcomeUnknown() {
    if (!this.method || this.method === "GET" || this.method === "HEAD") return false;
    return this.status === 0 || this.status === 502 || this.status === 504 || RELAY_UNANSWERED.includes(this.code);
  }

  /** True for 401 */
  get isUnauthorized() {
    return this.status === 401;
  }

  /** True for 403 */
  get isForbidden() {
    return this.status === 403;
  }

  /** True for 422 */
  get isValidation() {
    return this.status === 422;
  }

  /** True for 429 */
  get isRateLimited() {
    return this.status === 429;
  }

  /** True for 5xx */
  get isServerError() {
    return this.status >= 500 && this.status < 600;
  }

  /** True for network / timeout errors (status = 0) */
  get isNetworkError() {
    return this.status === 0;
  }
}

import * as Sentry from "@sentry/react-native";

export interface ApiErrorBody {
  success?: false;
  message?: string;
  code?: string;
  errors?: { field: string; message: string }[];
  [k: string]: unknown;
}

/** Every failed request surfaces as this, so screens never touch axios internals. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string,
    public readonly data: ApiErrorBody = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
  /** Only unexpected failures go to Sentry: 5xx as exceptions, network drops as breadcrumbs. 4xx are normal flow. */
  reportToSentry() {
    if (this.status >= 500) Sentry.captureException(this);
    else if (this.status === 0) Sentry.addBreadcrumb({ category: "network", level: "warning", message: this.code });
  }
  get fieldErrors(): Record<string, string> {
    return Object.fromEntries((this.data.errors ?? []).map((e) => [e.field, e.message]));
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;
export const isNetworkError = (e: unknown) => isApiError(e) && e.code === "network_error";

export const errorMessage = (e: unknown, fallback = "Something went wrong. Please try again."): string =>
  isApiError(e) ? e.message : e instanceof Error && __DEV__ ? e.message : fallback;

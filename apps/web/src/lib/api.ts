import "server-only";
import { z } from "zod";
import {
  fastApiErrorCodeSchema,
  type FastApiErrorCode,
} from "@/lib/auth-errors";

const DEFAULT_TIMEOUT_MS = 5000;

export type ApiErrorCode =
  | "missing_config"
  | "timeout"
  | "network"
  | "http_error"
  | "invalid_response";

export const fastApiErrorEnvelopeSchema = z.object({
  error: z.object({
    code: fastApiErrorCodeSchema,
    type: z.string(),
    message: z.string(),
    request_id: z.string(),
  }),
});

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status?: number;
  readonly apiCode?: FastApiErrorCode;

  constructor(
    code: ApiErrorCode,
    message: string,
    options?: { status?: number; apiCode?: FastApiErrorCode },
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = options?.status;
    this.apiCode = options?.apiCode;
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  acceptStatuses?: readonly number[];
  cache?: RequestCache;
}

function getApiBaseUrl(): string {
  const raw = process.env.API_URL?.trim();
  if (!raw) {
    throw new ApiError("missing_config", "API_URL environment variable is not set");
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ApiError("missing_config", "API_URL must be a valid URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ApiError("missing_config", "API_URL must use http or https");
  }

  return raw.replace(/\/+$/, "");
}

async function parseErrorEnvelopeCode(
  response: Response,
): Promise<FastApiErrorCode | undefined> {
  try {
    const rawBody: unknown = await response.json();
    const parsed = fastApiErrorEnvelopeSchema.safeParse(rawBody);
    return parsed.success ? parsed.data.error.code : undefined;
  } catch {
    return undefined;
  }
}

async function executeApiFetch(
  path: string,
  options: ApiRequestOptions = {},
): Promise<{ response: Response; normalizedPath: string }> {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...options.headers,
    };

    const init: RequestInit = {
      method: options.method ?? "GET",
      headers,
      signal: controller.signal,
      cache: options.cache ?? "no-store",
    };

    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(options.body);
    }

    response = await fetch(url, init);
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiError(
        "timeout",
        `Request to ${normalizedPath} timed out after ${timeoutMs}ms`,
      );
    }
    throw new ApiError("network", `Network error calling ${normalizedPath}`);
  } finally {
    clearTimeout(timer);
  }

  const isAccepted = options.acceptStatuses
    ? options.acceptStatuses.includes(response.status)
    : response.ok;

  if (!isAccepted) {
    const apiCode = await parseErrorEnvelopeCode(response);
    throw new ApiError(
      "http_error",
      `API returned unexpected status ${response.status}`,
      { status: response.status, apiCode },
    );
  }

  return { response, normalizedPath };
}

export async function apiRequest<TSchema extends z.ZodType>(
  path: string,
  schema: TSchema,
  options: ApiRequestOptions = {},
): Promise<{ status: number; data: z.infer<TSchema> }> {
  const { response, normalizedPath } = await executeApiFetch(path, options);

  let rawJson: unknown;
  try {
    rawJson = await response.json();
  } catch {
    throw new ApiError(
      "invalid_response",
      `API returned non-JSON body for ${normalizedPath}`,
      { status: response.status },
    );
  }

  const parsed = schema.safeParse(rawJson);
  if (!parsed.success) {
    throw new ApiError(
      "invalid_response",
      `API response for ${normalizedPath} failed schema validation`,
      { status: response.status },
    );
  }

  return { status: response.status, data: parsed.data };
}

export async function apiRequestVoid(
  path: string,
  options: ApiRequestOptions = {},
): Promise<{ status: number }> {
  const { response } = await executeApiFetch(path, options);
  return { status: response.status };
}

export const healthCheckStatusSchema = z.enum(["ok", "fail"]);

export const healthReadySchema = z.object({
  status: z.enum(["ok", "unavailable"]),
  checks: z.object({
    database: healthCheckStatusSchema,
    redis: healthCheckStatusSchema,
  }),
});

export type HealthReadyResponse = z.infer<typeof healthReadySchema>;

export type HealthUnreachableReason =
  | "missing_config"
  | "timeout"
  | "network"
  | "invalid_response";

export type HealthState =
  | { state: "ready"; data: HealthReadyResponse }
  | { state: "degraded"; data: HealthReadyResponse }
  | { state: "unreachable"; reason: HealthUnreachableReason };

export async function getHealthReady(options?: {
  headers?: Record<string, string>;
}): Promise<HealthState> {
  try {
    const { data } = await apiRequest("/health/ready", healthReadySchema, {
      acceptStatuses: [200, 503],
      headers: options?.headers,
    });
    return data.status === "ok"
      ? { state: "ready", data }
      : { state: "degraded", data };
  } catch (error: unknown) {
    if (error instanceof ApiError) {
      const reason: HealthUnreachableReason =
        error.code === "http_error" ? "invalid_response" : error.code;
      return { state: "unreachable", reason };
    }
    return { state: "unreachable", reason: "network" };
  }
}

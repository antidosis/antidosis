"use client";

/** JSON envelope shapes some routes return instead of a bare array. */
interface ErrorBody {
  error?: unknown;
}

/** Zod issue entries as returned by routes that pass issues through. */
interface IssueLike {
  message?: string;
}

/** Routes return `error` as a string, a Zod issues array, or an object — normalize to a readable sentence. */
function errorMessage(data: ErrorBody, fallback: string): string {
  const { error } = data;
  if (typeof error === "string" && error) return error;
  if (Array.isArray(error)) {
    const messages = (error as IssueLike[])
      .map((i) => i?.message)
      .filter((m): m is string => typeof m === "string" && m.length > 0);
    if (messages.length > 0) return messages.join(", ");
  }
  if (error && typeof error === "object") {
    const message = (error as IssueLike).message;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}

export async function apiGet<T = unknown>(path: string): Promise<T> {
  const res = await fetch(path);
  // Status-only on purpose: GET error bodies can echo server internals.
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`);
  return (await res.json()) as T;
}

export async function apiPost<T = unknown>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as ErrorBody;
  if (!res.ok) throw new Error(errorMessage(data, `POST ${path} failed: ${res.status}`));
  return data as T;
}

export async function apiPatch<T = unknown>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as ErrorBody;
  if (!res.ok) throw new Error(errorMessage(data, `PATCH ${path} failed: ${res.status}`));
  return data as T;
}

export async function apiDelete<T = unknown>(path: string): Promise<T> {
  const res = await fetch(path, { method: "DELETE" });
  const data = (await res.json().catch(() => ({}))) as ErrorBody;
  if (!res.ok) throw new Error(errorMessage(data, `DELETE ${path} failed: ${res.status}`));
  return data as T;
}

export function friendlyError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg || fallback;
}

export function isSafeUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function sanitizePath(input: string): string {
  // Prevent path traversal and open redirects (incl. protocol-relative //host)
  return input
    .replace(/[^a-zA-Z0-9-_/]/g, "")
    .replace(/\.\./g, "")
    .replace(/^[/.\s]+/, "");
}

/** Entity ids accepted by Relay commands: full UUIDs or hex short-id prefixes. */
export function isValidEntityId(id: string): boolean {
  return /^[a-f0-9-]{4,36}$/i.test(id);
}

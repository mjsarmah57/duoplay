"use client";
export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}
export async function apiFetch<T = unknown>(url: string, init?: { method?: string; body?: unknown; signal?: AbortSignal }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: init?.signal, cache: "no-store", credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data?.error?.code ?? "HTTP_" + res.status, data?.error?.message ?? "Request failed", res.status);
  return data as T;
}

"use client";
import { useCallback, useEffect, useState } from "react";
import { apiFetch, ApiError } from "./api";
export function useFetch<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setData(await apiFetch<T>(url)); setError(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Couldn't load"); }
  }, [url]);
  useEffect(() => { void load(); }, [load]);
  return { data, error, reload: load, setData };
}

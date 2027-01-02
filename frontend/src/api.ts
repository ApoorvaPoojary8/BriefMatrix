const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the server. Check that the backend is running.');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw Object.assign(new Error(json?.error?.message ?? `Request failed (${res.status}).`), { code: json?.error?.code });
  }
  return json.data as T;
}

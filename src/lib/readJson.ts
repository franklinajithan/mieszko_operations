export async function readJson<T extends { success?: boolean; error?: string }>(
  res: Response,
  fallback: T
): Promise<T> {
  const text = await res.text();
  if (!text) {
    return {
      ...fallback,
      success: false,
      error: `Empty response from server (${res.status}). Restart npm run dev so API routes are loaded.`,
    };
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    return {
      ...fallback,
      success: false,
      error: `Server did not return JSON (${res.status}). Restart the app server.`,
    };
  }
}

function qs(params: Record<string, string | undefined>) {
  const u = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) u.set(k, v);
  });
  return u.toString();
}

async function readJson(res: Response) {
  const text = await res.text();
  if (!text) return { success: false, error: 'Empty response' };
  try {
    return JSON.parse(text);
  } catch {
    return { success: false, error: 'Invalid JSON response' };
  }
}

export async function fetchExceptions(params: Record<string, string | undefined> = {}) {
  return readJson(await fetch(`/api/exceptions?${qs(params)}`));
}

export async function fetchExceptionSummary(params: Record<string, string | undefined> = {}) {
  return readJson(await fetch(`/api/exceptions/summary?${qs(params)}`));
}

export async function fetchExceptionStores() {
  return readJson(await fetch('/api/exceptions/stores'));
}

export async function fetchExceptionDetail(id: string) {
  return readJson(await fetch(`/api/exceptions/${encodeURIComponent(id)}`));
}

export async function patchException(id: string, body: Record<string, unknown>) {
  return readJson(
    await fetch(`/api/exceptions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  );
}

export async function recalculateExceptions(actor: string) {
  return readJson(
    await fetch('/api/exceptions/recalculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor }),
    })
  );
}

export async function confirmExceptionMatch(deliveryId: string, reconciliationId: string, actor: string) {
  return readJson(
    await fetch('/api/exceptions/match/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deliveryId, reconciliationId, actor }),
    })
  );
}

export async function rejectExceptionMatch(deliveryId: string, reconciliationId: string, actor: string, reason: string) {
  return readJson(
    await fetch('/api/exceptions/match/reject', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deliveryId, reconciliationId, actor, reason }),
    })
  );
}

export async function bulkExceptions(body: Record<string, unknown>) {
  return readJson(
    await fetch('/api/exceptions/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  );
}

export async function importDeliveryRows(rows: Record<string, unknown>[], sourceFile: string, actor: string) {
  return readJson(
    await fetch('/api/deliveries/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows, sourceFile, actor }),
    })
  );
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, message: string, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch (err) {
    throw new ApiError(
      0,
      err instanceof Error ? err.message : 'Unable to connect to local FlashCheck server',
      'NETWORK_ERROR',
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!response.ok) {
    if (contentType.includes('application/json')) {
      const payload = (await response.json()) as {
        error?: string;
        code?: string;
        details?: unknown;
      };
      throw new ApiError(
        response.status,
        payload.error ?? `Request failed (${response.status})`,
        payload.code ?? 'HTTP_ERROR',
        payload.details,
      );
    }
    const text = await response.text();
    throw new ApiError(response.status, text || `Request failed (${response.status})`, 'HTTP_ERROR');
  }

  if (contentType.includes('text/csv')) {
    return (await response.text()) as unknown as T;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function downloadCsvFromEndpoint(
  path: string,
  fallbackFilename: string,
  init: RequestInit = {},
): Promise<string> {
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });

  if (!response.ok) {
    const errJson = (await response.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(response.status, errJson.error ?? 'Failed to export CSV');
  }

  const disposition = response.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] ?? fallbackFilename;
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return filename;
}

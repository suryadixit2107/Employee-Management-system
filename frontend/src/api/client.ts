// Small wrapper around fetch.
// - adds the access token to every request
// - if the API says 401, tries /auth/refresh once (refresh token is an http-only cookie)
// - turns error responses into an ApiError with a readable message

let accessToken: string | null = null;
let onSessionExpired: () => void = () => {};

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

type Options = {
  method?: string;
  body?: unknown;
  form?: FormData;
};

// if several requests get 401 at the same time, only refresh once
let refreshing: Promise<boolean> | null = null;

export async function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) return false;
        const data = await res.json();
        setAccessToken(data.access_token);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

async function send(path: string, options: Options): Promise<Response> {
  const headers: Record<string, string> = {};
  if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form; // browser sets the multipart content-type itself
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  try {
    return await fetch(`/api${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
      credentials: "same-origin",
    });
  } catch {
    // network down, server not reachable, ...
    throw new ApiError(0, "Cannot reach the server. Check your connection and try again.");
  }
}

async function errorFrom(res: Response): Promise<ApiError> {
  try {
    const data = await res.json();
    const err = data.error ?? {};
    let message: string = err.message ?? `Request failed (${res.status})`;
    // validation errors: show the first field error too
    if (Array.isArray(err.details) && err.details.length > 0) {
      const first = err.details[0];
      message = `${message}: ${first.field} - ${first.message}`;
    }
    return new ApiError(res.status, message, err.details);
  } catch {
    return new ApiError(res.status, `Request failed (${res.status})`);
  }
}

async function request(path: string, options: Options = {}): Promise<Response> {
  let res = await send(path, options);

  if (res.status === 401 && !path.startsWith("/auth/")) {
    const ok = await refreshSession();
    if (ok) {
      res = await send(path, options);
    } else {
      onSessionExpired();
    }
  }

  if (!res.ok) throw await errorFrom(res);
  return res;
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const res = await request(path, options);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// download a file (csv, uploaded document) with the auth header and save it
export async function downloadFile(path: string, fallbackName: string) {
  const res = await request(path);
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename="?([^"]+)"?/);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = match ? match[1] : fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

let accessToken = "";
let pendingRefresh = null;
let onSessionExpired = () => {};
export class HttpError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
export function sessionExpired(callback) {
  onSessionExpired = callback;
}
async function decode(response) {
  const content = await response.json();
  if (!response.ok)
    throw new HttpError(
      content.error?.message ?? "Request failed.",
      response.status,
    );
  return content.data;
}
async function refreshSession() {
  const response = await fetch("/api/v1/auth/refresh", {
    method: "POST",
    credentials: "same-origin",
  });
  const session = await decode(response);
  accessToken = session.accessToken;
  return session;
}
export function restoreSession() {
  if (pendingRefresh) return pendingRefresh;
  pendingRefresh = (
    navigator.locks
      ? navigator.locks.request("stockroom-session-refresh", refreshSession)
      : refreshSession()
  ).finally(() => {
    pendingRefresh = null;
  });
  return pendingRefresh;
}
export async function login(email, password) {
  const session = await decode(
    await fetch("/api/v1/auth/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
  );
  accessToken = session.accessToken;
  return session.user;
}
export async function logout() {
  await decode(
    await fetch("/api/v1/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    }),
  );
  accessToken = "";
}
export async function response(path, options = {}, canRefreshSession = true) {
  const headers = new Headers(options.headers);
  if (accessToken) headers.set("Authorization", "Bearer " + accessToken);
  const result = await fetch("/api/v1" + path, {
    ...options,
    headers,
    credentials: "same-origin",
  });
  if (result.status === 401 && canRefreshSession) {
    try {
      await restoreSession();
      return response(path, options, false);
    } catch {
      accessToken = "";
      onSessionExpired();
    }
  }
  return result;
}
export async function api(path, method = "GET", body, requestId) {
  const headers = {};
  const isFile = body instanceof Blob;
  if (body !== undefined) {
    headers["Content-Type"] = isFile ? body.type : "application/json";
  }
  if (method !== "GET")
    headers["Idempotency-Key"] = requestId ?? crypto.randomUUID();
  return decode(
    await response(path, {
      method,
      headers,
      ...(body !== undefined
        ? { body: isFile ? body : JSON.stringify(body) }
        : {}),
    }),
  );
}
export async function download(path, name) {
  const result = await response(path);
  if (!result.ok) {
    throw new HttpError("Export could not be completed.", result.status);
  }
  const url = URL.createObjectURL(await result.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

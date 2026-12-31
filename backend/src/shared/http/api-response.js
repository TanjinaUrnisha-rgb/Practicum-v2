export function success(data) {
  return { data };
}
export function failure(code, message, requestId, details) {
  return {
    error: { code, message, ...(details?.length ? { details } : {}) },
    requestId,
  };
}

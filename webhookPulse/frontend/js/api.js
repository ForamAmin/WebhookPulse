function parseDetail(payload) {
  if (!payload || payload.detail == null) {
    return "Request failed";
  }
  if (typeof payload.detail === "string") {
    return payload.detail;
  }
  if (Array.isArray(payload.detail)) {
    return payload.detail
      .map((item) => item.msg || JSON.stringify(item))
      .join("; ");
  }
  return JSON.stringify(payload.detail);
}

async function api(path, options = {}) {
  const {
    method = "GET",
    body,
    auth = true,
  } = options;

  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Unable to reach the API. Check the API URL and CORS settings.");
  }

  let payload = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { detail: text };
    }
  }

  if (response.status === 401 && auth) {
    clearSession();
    throw new Error(parseDetail(payload) || "Session expired");
  }

  if (!response.ok) {
    throw new Error(parseDetail(payload));
  }

  return payload;
}

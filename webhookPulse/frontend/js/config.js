const TOKEN_KEY = "webhookpulse_token";
const EMAIL_KEY = "webhookpulse_email";

function resolveApiBase() {
  // For a static deployment, define `window.WEBHOOKPULSE_API_URL` before this
  // file, or use `?api=https://your-api.example.com` once. Same-origin is the
  // default so the bundled FastAPI app works without configuration.
  const configured = window.WEBHOOKPULSE_API_URL;
  const queryApi = new URLSearchParams(location.search).get("api");
  const savedApi = localStorage.getItem("webhookpulse_api_url");
  const value = configured || queryApi || savedApi;

  if (queryApi) localStorage.setItem("webhookpulse_api_url", queryApi);
  if (value) return value.replace(/\/$/, "");
  if (location.protocol === "file:") return "http://127.0.0.1:8000";
  // Static preview servers are separate from FastAPI during local development.
  if (["localhost", "127.0.0.1"].includes(location.hostname) && location.port !== "8000") {
    return "http://127.0.0.1:8000";
  }
  return "";
}

const API_BASE = resolveApiBase();

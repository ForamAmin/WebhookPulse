const PAGE = document.getElementById("page");
const TOAST = document.getElementById("toast");

const PAGE_META = {
  overview: { title: "Overview", subtitle: "Delivery volume and current pipeline state" },
  endpoints: { title: "Endpoints", subtitle: "Provider ingest URLs and destinations" },
  events: { title: "Events", subtitle: "Tenant event history, newest first" },
  event: { title: "Event", subtitle: "Payload, correlation, and delivery attempts" },
  dlq: { title: "Dead letter", subtitle: "Exhausted events — replay re-queues delivery" },
};

let currentRoute = { name: "overview" };
let pollTimer = null;
let toastTimer = null;
let eventsCache = [];
let eventQuery = "";
let eventStatus = "";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

function ingestUrl(endpointId) {
  const origin = API_BASE || location.origin;
  return `${origin}/webhooks/${endpointId}`;
}

function statusPill(status) {
  const safe = escapeHtml(status || "unknown");
  return `<span class="pill ${safe}">${safe}</span>`;
}

function showToast(message) {
  TOAST.textContent = message;
  TOAST.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    TOAST.hidden = true;
  }, 2800);
}

function goToSignin() {
  stopPolling();
  window.location.href = "./signin.html";
}

function parseRoute() {
  const raw = (location.hash || "#/overview").replace(/^#/, "");
  const parts = raw.split("/").filter(Boolean);
  if (parts[0] === "events" && parts[1]) {
    return { name: "event", id: decodeURIComponent(parts[1]) };
  }
  if (["overview", "endpoints", "events", "dlq"].includes(parts[0])) {
    return { name: parts[0] };
  }
  return { name: "overview" };
}

function emptyState(message) {
  return `<div class="empty">${escapeHtml(message)}</div>`;
}

function eventsTable(events, options = {}) {
  const { showReplay = false } = options;
  if (!events.length) {
    return emptyState("No events yet.");
  }

  const rows = events.map((event) => {
    const replay = showReplay && event.status === "dlq"
      ? `<button class="btn" data-replay="${escapeHtml(event.event_id)}">Replay</button>`
      : "";
    return `
      <tr class="row-click" data-event="${escapeHtml(event.event_id)}">
        <td><a href="#/events/${encodeURIComponent(event.event_id)}">${escapeHtml(event.event_id)}</a></td>
        <td>${statusPill(event.status)}</td>
        <td class="mono">${escapeHtml(event.event_type || "—")}</td>
        <td class="mono">${escapeHtml(event.provider || "—")}</td>
        <td>${escapeHtml(event.attempt_count ?? 0)}</td>
        <td>${escapeHtml(formatTime(event.created_at || event.received_at))}</td>
        <td>${replay}</td>
      </tr>
    `;
  }).join("");

  return `
    <div class="panel">
      <table>
        <thead>
          <tr>
            <th>Event</th>
            <th>Status</th>
            <th>Type</th>
            <th>Provider</th>
            <th>Attempts</th>
            <th>Created</th>
            <th></th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

function filterEvents(events, query, status) {
  const q = query.trim().toLowerCase();
  return events.filter((event) => {
    if (status && event.status !== status) return false;
    if (!q) return true;
    return [
      event.event_id,
      event.correlation_id,
      event.endpoint_id,
      event.event_type,
      event.provider,
      event.provider_event_id,
    ].some((field) => String(field || "").toLowerCase().includes(q));
  });
}

async function renderOverview() {
  const [stats, events] = await Promise.all([
    api("/events/stats"),
    api("/events"),
  ]);
  const recent = events.slice(0, 12);
  const keys = ["total", "delivered", "retrying", "dlq", "queued", "received", "processing"];

  PAGE.innerHTML = `
    <div class="stats">
      ${keys.map((key) => `
        <div class="stat">
          <div class="label">${escapeHtml(key)}</div>
          <div class="value">${escapeHtml(stats[key] ?? 0)}</div>
        </div>
      `).join("")}
    </div>
    <div class="panel">
      <div class="panel-head">
        <strong>Recent events</strong>
        <a href="#/events">View all</a>
      </div>
    </div>
    ${eventsTable(recent)}
  `;
}

async function renderEndpoints() {
  const endpoints = await api("/endpoints");
  const origin = API_BASE || location.origin;
  const suggestedDest = `${origin}/test-receiver/success`;

  const rows = endpoints.length
    ? endpoints.map((endpoint) => {
        const url = ingestUrl(endpoint.endpoint_id);
        return `
          <tr>
            <td class="mono">${escapeHtml(endpoint.endpoint_id)}</td>
            <td>${escapeHtml(endpoint.provider)}</td>
            <td class="mono">${escapeHtml(endpoint.destination_url)}</td>
            <td>${statusPill(endpoint.status)}</td>
            <td>
              <div class="webhook-url">
                <code title="${escapeHtml(url)}">${escapeHtml(url)}</code>
                <button class="btn" data-copy="${escapeHtml(url)}">Copy</button>
              </div>
            </td>
          </tr>
        `;
      }).join("")
    : `<tr><td colspan="5">${emptyState("No endpoints yet. Create one to receive webhooks.")}</td></tr>`;

  PAGE.innerHTML = `
    <div class="grid-2">
      <div class="panel">
        <div class="panel-head"><strong>Configured endpoints</strong></div>
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Provider</th>
              <th>Destination</th>
              <th>Status</th>
              <th>Ingest URL</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <form id="create-endpoint" class="panel form-card">
        <strong>Create endpoint</strong>
        <label>Provider
          <select name="provider" required>
            <option value="razorpay">razorpay</option>
          </select>
        </label>
        <label>Destination URL
          <input type="url" name="destination_url" required placeholder="${escapeHtml(suggestedDest)}" />
        </label>
        <label>Signing secret
          <input type="password" name="signing_secret" required />
        </label>
        <button type="submit" class="btn primary">Create</button>
        <p class="muted">The ingest URL is returned on create. Providers POST to <span class="mono">/webhooks/{endpoint_id}</span>.</p>
      </form>
    </div>
  `;
}

function eventsListMarkup(forceStatus) {
  const scoped = forceStatus
    ? eventsCache.filter((event) => event.status === forceStatus)
    : eventsCache;
  const status = forceStatus ? forceStatus : eventStatus;
  const filtered = filterEvents(scoped, eventQuery, status);

  return `
    <div class="panel" style="margin-bottom: 12px;">
      <div class="panel-head">
        <strong>${forceStatus ? "DLQ events" : "All events"}</strong>
        <div class="toolbar">
          <input id="event-query" type="search" placeholder="Search id, type, correlation…" value="${escapeHtml(eventQuery)}" />
          ${forceStatus ? "" : `
            <select id="event-status">
              <option value="">All statuses</option>
              <option value="received">received</option>
              <option value="queued">queued</option>
              <option value="processing">processing</option>
              <option value="retrying">retrying</option>
              <option value="delivered">delivered</option>
              <option value="dlq">dlq</option>
            </select>
          `}
        </div>
      </div>
    </div>
    <div id="events-table">${eventsTable(filtered, { showReplay: Boolean(forceStatus) })}</div>
  `;
}

async function renderEvents(forceStatus) {
  eventsCache = await api("/events");
  PAGE.innerHTML = eventsListMarkup(forceStatus);
  if (!forceStatus) {
    const select = PAGE.querySelector("#event-status");
    if (select) select.value = eventStatus;
  }
}

async function renderEvent(eventId) {
  const data = await api(`/events/${encodeURIComponent(eventId)}`);
  const event = data.event;
  const attempts = [...(data.delivery_attempts || [])]
    .sort((a, b) => (a.attempt_number || 0) - (b.attempt_number || 0));

  const replay = event.status === "dlq"
    ? `<button class="btn primary" data-replay="${escapeHtml(event.event_id)}">Replay</button>`
    : "";

  PAGE.innerHTML = `
    <div class="panel-head" style="padding: 0 0 16px;">
      <a href="#/events">← Events</a>
      ${replay}
    </div>
    <div class="grid-2">
      <div class="panel">
        <div class="panel-head"><strong>Event</strong>${statusPill(event.status)}</div>
        <dl class="kv">
          <dt>event_id</dt><dd>${escapeHtml(event.event_id)}</dd>
          <dt>correlation_id</dt><dd>${escapeHtml(event.correlation_id)}</dd>
          <dt>endpoint_id</dt><dd>${escapeHtml(event.endpoint_id)}</dd>
          <dt>provider</dt><dd>${escapeHtml(event.provider)}</dd>
          <dt>event_type</dt><dd>${escapeHtml(event.event_type || "—")}</dd>
          <dt>provider_event_id</dt><dd>${escapeHtml(event.provider_event_id || "—")}</dd>
          <dt>attempt_count</dt><dd>${escapeHtml(event.attempt_count ?? 0)}</dd>
          <dt>received_at</dt><dd>${escapeHtml(formatTime(event.received_at))}</dd>
        </dl>
        <div class="panel-head"><strong>Payload</strong></div>
        <pre class="code">${escapeHtml(JSON.stringify(event.payload, null, 2))}</pre>
      </div>
      <div class="panel">
        <div class="panel-head"><strong>Delivery attempts</strong></div>
        ${attempts.length ? `
          <ul class="attempts">
            ${attempts.map((attempt) => `
              <li>
                <div class="toolbar">
                  <strong>#${escapeHtml(attempt.attempt_number)}</strong>
                  ${statusPill(attempt.status_code != null && attempt.status_code < 400 ? "ok" : "bad")}
                </div>
                <dl class="kv" style="padding: 10px 0 0;">
                  <dt>status_code</dt><dd>${escapeHtml(attempt.status_code ?? "—")}</dd>
                  <dt>response_time_ms</dt><dd>${escapeHtml(attempt.response_time_ms ?? "—")}</dd>
                  <dt>error</dt><dd>${escapeHtml(attempt.error || "—")}</dd>
                  <dt>started_at</dt><dd>${escapeHtml(formatTime(attempt.started_at))}</dd>
                  <dt>completed_at</dt><dd>${escapeHtml(formatTime(attempt.completed_at))}</dd>
                </dl>
                <pre class="code">${escapeHtml(attempt.response_body || "")}</pre>
              </li>
            `).join("")}
          </ul>
        ` : emptyState("No delivery attempts recorded yet.")}
      </div>
    </div>
  `;
}

async function loadSession() {
  if (!isAuthenticated()) {
    goToSignin();
    return false;
  }
  try {
    const me = await fetchMe();
    document.getElementById("session-role").textContent = me.role || "admin";
    document.getElementById("session-email").textContent = getStoredEmail() || "signed in";
    return true;
  } catch (error) {
    clearSession();
    goToSignin();
    return false;
  }
}

async function render() {
  currentRoute = parseRoute();
  if (!(await loadSession())) {
    return;
  }

  const meta = PAGE_META[currentRoute.name] || PAGE_META.overview;
  document.getElementById("page-title").textContent =
    currentRoute.name === "event" ? currentRoute.id : meta.title;
  document.getElementById("page-subtitle").textContent = meta.subtitle;

  document.querySelectorAll(".nav a").forEach((link) => {
    const active = currentRoute.name === "event"
      ? link.dataset.nav === "events"
      : link.dataset.nav === currentRoute.name;
    link.classList.toggle("is-active", active);
  });

  PAGE.innerHTML = `<div class="empty">Loading…</div>`;

  try {
    if (currentRoute.name === "endpoints") await renderEndpoints();
    else if (currentRoute.name === "events") await renderEvents();
    else if (currentRoute.name === "dlq") await renderEvents("dlq");
    else if (currentRoute.name === "event") await renderEvent(currentRoute.id);
    else await renderOverview();
  } catch (error) {
    if (!isAuthenticated()) {
      goToSignin();
      return;
    }
    PAGE.innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`;
  }
}

function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = null;
}

function syncPolling() {
  stopPolling();
  const enabled = document.getElementById("auto-refresh").checked;
  const dot = document.getElementById("refresh-dot");
  if (dot) dot.classList.toggle("is-off", !enabled);
  if (enabled && isAuthenticated()) {
    pollTimer = setInterval(() => {
      render();
    }, 5000);
  }
}

document.getElementById("logout-btn").addEventListener("click", () => {
  clearSession();
  goToSignin();
});

document.getElementById("refresh-btn").addEventListener("click", () => render());
document.getElementById("auto-refresh").addEventListener("change", syncPolling);

PAGE.addEventListener("click", async (event) => {
  const copyBtn = event.target.closest("[data-copy]");
  if (copyBtn) {
    try {
      await navigator.clipboard.writeText(copyBtn.dataset.copy);
      showToast("Copied ingest URL");
    } catch {
      showToast(copyBtn.dataset.copy);
    }
    return;
  }

  const replayBtn = event.target.closest("[data-replay]");
  if (replayBtn) {
    event.preventDefault();
    event.stopPropagation();
    try {
      await api(`/events/${encodeURIComponent(replayBtn.dataset.replay)}/replay`, {
        method: "POST",
      });
      showToast("Event queued for replay");
      await render();
    } catch (error) {
      showToast(error.message);
    }
    return;
  }
});

PAGE.addEventListener("submit", async (event) => {
  if (event.target.id !== "create-endpoint") return;
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    const created = await api("/endpoints", {
      method: "POST",
      body: {
        provider: form.get("provider"),
        destination_url: form.get("destination_url"),
        signing_secret: form.get("signing_secret"),
      },
    });
    showToast(`Created ${created.endpoint_id}`);
    await render();
  } catch (error) {
    showToast(error.message);
  }
});

function applyEventFilters() {
  const table = PAGE.querySelector("#events-table");
  if (!table) return;
  const forceStatus = currentRoute.name === "dlq" ? "dlq" : "";
  const scoped = forceStatus
    ? eventsCache.filter((item) => item.status === forceStatus)
    : eventsCache;
  const status = forceStatus || eventStatus;
  table.innerHTML = eventsTable(filterEvents(scoped, eventQuery, status), {
    showReplay: Boolean(forceStatus),
  });
}

PAGE.addEventListener("input", (event) => {
  if (event.target.id !== "event-query") return;
  eventQuery = event.target.value;
  applyEventFilters();
});

PAGE.addEventListener("change", (event) => {
  if (event.target.id !== "event-status") return;
  eventStatus = event.target.value;
  applyEventFilters();
});

window.addEventListener("hashchange", render);
render();
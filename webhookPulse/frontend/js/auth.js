function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function getStoredEmail() {
  return localStorage.getItem(EMAIL_KEY) || "";
}

function setSession(token, email) {
  localStorage.setItem(TOKEN_KEY, token);
  if (email) {
    localStorage.setItem(EMAIL_KEY, email);
  }
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EMAIL_KEY);
}

function isAuthenticated() {
  return Boolean(getToken());
}

async function login(email, password) {
  const data = await api("/auth/login", {
    method: "POST",
    auth: false,
    body: { email, password },
  });
  setSession(data.access_token, email);
  return data;
}

async function register(email, password, companyName) {
  const data = await api("/auth/register", {
    method: "POST",
    auth: false,
    body: {
      email,
      password,
      company_name: companyName,
    },
  });
  setSession(data.access_token, email);
  return data;
}

async function fetchMe() {
  return api("/auth/me");
}

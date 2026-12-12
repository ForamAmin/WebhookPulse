document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const errorEl = document.getElementById("auth-error");
  const tabs = document.querySelectorAll("[data-auth-tab]");

  // Already signed in? Skip straight to the dashboard.
  if (typeof isAuthenticated === "function" && isAuthenticated()) {
    window.location.href = "./dashboard.html";
    return;
  }

  function showError(message) {
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function clearError() {
    if (!errorEl) return;
    errorEl.hidden = true;
    errorEl.textContent = "";
  }

  function setBusy(form, busy) {
    const btn = form.querySelector("button[type='submit']");
    if (btn) btn.disabled = busy;
  }

  // Tab switching between Sign in / Create tenant
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("is-active"));
      tab.classList.add("is-active");
      clearError();

      const mode = tab.dataset.authTab;
      if (mode === "login") {
        loginForm.hidden = false;
        registerForm.hidden = true;
      } else {
        loginForm.hidden = true;
        registerForm.hidden = false;
      }
    });
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearError();

    const email = loginForm.email.value.trim();
    const password = loginForm.password.value;

    setBusy(loginForm, true);
    try {
      await login(email, password);
      window.location.href = "./dashboard.html";
    } catch (err) {
      showError(err.message || "Sign in failed");
    } finally {
      setBusy(loginForm, false);
    }
  });

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearError();

    const companyName = registerForm.company_name.value.trim();
    const email = registerForm.email.value.trim();
    const password = registerForm.password.value;

    setBusy(registerForm, true);
    try {
      await register(email, password, companyName);
      window.location.href = "./dashboard.html";
    } catch (err) {
      showError(err.message || "Registration failed");
    } finally {
      setBusy(registerForm, false);
    }
  });
});
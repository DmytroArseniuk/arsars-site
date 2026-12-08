    function webApp() {
      return window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
    }

    function initDataValue() {
      const app = webApp();
      if (app && typeof app.initData === "string" && app.initData !== "") return app.initData;
      const rawHash = window.location.hash || "";
      const hash = rawHash.charAt(0) === "#" ? rawHash.slice(1) : rawHash;
      if (!hash) return "";
      return new URLSearchParams(hash).get("tgWebAppData") || "";
    }

    function showError(message) {
      errorEl.textContent = message;
    }

    function clearError() {
      errorEl.textContent = "";
    }

    function failureText(action, status) {
      if (status === 401 && !initDataValue()) return "Telegram did not send sign-in data.";
      if (status === 401) return "Telegram sign-in was rejected.";
      return "Could not " + action + " (" + status + ").";
    }

    const startupApp = webApp();
    if (startupApp && typeof startupApp.ready === "function") startupApp.ready();

    function authHeaders(extra) {
      const headers = extra ? Object.assign({}, extra) : {};
      const data = initDataValue();
      if (data) headers.Authorization = "tma " + data;
      return headers;
    }

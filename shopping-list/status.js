    let apiInFlight = 0;
    let statusToken = 0;

    function setStatusLabel(text) {
      if (text) syncStatus.setAttribute("aria-label", text);
      else syncStatus.removeAttribute("aria-label");
    }

    function showBusy() {
      apiInFlight += 1;
      statusToken += 1;
      syncStatus.hidden = false;
      syncStatus.classList.remove("ok", "bad", "leaving");
      syncStatus.classList.add("busy");
      setStatusLabel("Saving");
    }

    function finishStatus(ok) {
      apiInFlight = Math.max(0, apiInFlight - 1);
      if (apiInFlight > 0) {
        setStatusLabel("Saving");
        return;
      }
      const token = statusToken;
      syncStatus.classList.remove("busy");
      syncStatus.classList.add(ok ? "ok" : "bad");
      setStatusLabel(ok ? "Saved" : "Not saved");
      window.setTimeout(function () {
        if (token !== statusToken || apiInFlight > 0) return;
        syncStatus.classList.add("leaving");
        window.setTimeout(function () {
          if (token !== statusToken || apiInFlight > 0) return;
          syncStatus.hidden = true;
          syncStatus.classList.remove("ok", "bad", "leaving", "busy");
          setStatusLabel("");
        }, 420);
      }, 700);
    }
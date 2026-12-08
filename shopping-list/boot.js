    function clearLists() {
      list.querySelectorAll("li.item").forEach((node) => node.remove());
      divider.hidden = true;
      list.hidden = true;
      emptyMark.hidden = true;
      fab.hidden = true;
    }

    async function load() {
      let res;
      try {
        res = await api("/api/items");
      } catch (error) {
        clearLists();
        listWrap.hidden = false;
        showError("Could not load the list.");
        return;
      }
      if (!res.ok) {
        clearLists();
        if (res.status === 401) showDenied(failureText("load the list", res.status));
        else {
          listWrap.hidden = false;
          showError(failureText("load the list", res.status));
        }
        return;
      }
      const items = await res.json();
      clearError();
      render(items);
    }

    if (window.visualViewport) {
      let viewportHeight = window.visualViewport.height;
      window.visualViewport.addEventListener("resize", function () {
        const nextHeight = window.visualViewport.height;
        const active = document.activeElement;
        if (nextHeight > viewportHeight + 80 && active && active.classList && active.classList.contains("editor")) {
          active.blur();
        }
        viewportHeight = nextHeight;
      });
    }

    fab.addEventListener("mousedown", function (event) { event.preventDefault(); });
    fab.addEventListener("click", async function () {
      suppressBlur = true;
      const editing = list.querySelector("li.item.editing");
      if (editing) {
        const input = editing.querySelector(".editor");
        await saveRow(editing, input ? input.value.trim() : "");
      }
      insertDraft(false);
      releaseBlur();
    });

    load();

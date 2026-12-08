    const ICONS = {
      drag: "M11 18c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2zm-2-8c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm6 4c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z",
      delete: "M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"
    };

    function icon(name) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("width", "24");
      svg.setAttribute("height", "24");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("fill", "currentColor");
      path.setAttribute("d", ICONS[name]);
      svg.appendChild(path);
      return svg;
    }

    function compareItems(a, b) {
      if (Number(a.sort_order) !== Number(b.sort_order)) {
        return Number(a.sort_order) - Number(b.sort_order);
      }
      return Number(a.id) - Number(b.id);
    }

    function isDone(node) {
      let previous = node.previousElementSibling;
      while (previous) {
        if (previous === divider) return true;
        previous = previous.previousElementSibling;
      }
      return false;
    }

    function previousItem(li) {
      let node = li.previousElementSibling;
      while (node) {
        if (node.classList.contains("item")) return node;
        node = node.previousElementSibling;
      }
      return null;
    }

    function nextItem(li) {
      let node = li.nextElementSibling;
      while (node) {
        if (node.classList.contains("item")) return node;
        node = node.nextElementSibling;
      }
      return null;
    }

    function previousSavedId(li) {
      let node = li.previousElementSibling;
      while (node) {
        if (node === divider) return null;
        if (node.classList.contains("item") && node.dataset.id) return Number(node.dataset.id);
        node = node.previousElementSibling;
      }
      return null;
    }

    function itemById(id) {
      return list.querySelector('li.item[data-id="' + id + '"]');
    }

    function labelName(text) {
      const trimmed = text && String(text).trim();
      return trimmed ? trimmed : "item";
    }

    function setLabels(li, text) {
      const name = labelName(text);
      li.querySelector(".drag").setAttribute("aria-label", "Reorder " + name);
      li.querySelector(".check").setAttribute("aria-label", "Mark " + name + " bought");
    }

    function showApp() {
      denied.hidden = true;
      listWrap.hidden = false;
      fab.hidden = false;
    }

    function showDenied(message) {
      deniedText.textContent = message;
      denied.hidden = false;
      listWrap.hidden = true;
      fab.hidden = true;
      clearError();
    }

    function updateEmpty() {
      const items = [...list.querySelectorAll("li.item")];
      const has = items.length > 0;
      emptyMark.hidden = has;
      list.hidden = !has;
      divider.hidden = !items.some(isDone);
      markGroupTitles();
    }

    function showList() {
      showApp();
      emptyMark.hidden = true;
      list.hidden = false;
    }

    function rowShell(text) {
      const li = document.createElement("li");
      li.className = "item";
      const reveal = document.createElement("div");
      reveal.className = "remove-reveal";
      reveal.setAttribute("aria-hidden", "true");
      reveal.appendChild(icon("delete"));
      const row = document.createElement("div");
      row.className = "row";
      const handle = document.createElement("button");
      handle.type = "button";
      handle.className = "icon-btn drag";
      handle.appendChild(icon("drag"));
      const box = document.createElement("input");
      box.type = "checkbox";
      box.className = "check";
      const span = document.createElement("span");
      span.className = "headline";
      row.append(handle, box, span);
      li.append(reveal, row);
      setLabels(li, text);
      return li;
    }

    function renderItem(item) {
      const purchased = Number(item.purchased) === 1;
      const li = rowShell(item.text);
      li.dataset.id = String(item.id);
      li.dataset.text = item.text;
      if (item.parent_id != null) li.dataset.parentId = String(item.parent_id);
      if (purchased) li.classList.add("done");
      const box = li.querySelector(".check");
      box.checked = purchased;
      const span = li.querySelector(".headline");
      span.textContent = item.text;
      wireRow(li, function () { toggleItem(li.dataset.id); });
      return li;
    }

    function appendInSection(li, inDone) {
      if (inDone) list.appendChild(li);
      else divider.before(li);
    }

    function appendSection(sectionItems, inDone) {
      sectionItems.sort(compareItems).forEach((item) => {
        const li = renderItem(item);
        if (item.parent_id != null) li.classList.add("child");
        appendInSection(li, inDone);
      });
    }

    function render(items) {
      const open = items.filter((item) => Number(item.purchased) !== 1);
      const done = items.filter((item) => Number(item.purchased) === 1);
      list.querySelectorAll("li.item").forEach((node) => node.remove());
      list.querySelectorAll("li.slot").forEach((node) => node.remove());
      appendSection(open, false);
      appendSection(done, true);
      divider.hidden = done.length === 0;
      const has = open.length + done.length > 0;
      emptyMark.hidden = has;
      list.hidden = !has;
      showApp();
      markGroupTitles();
    }

    function markGroupTitles() {
      const rows = [...list.querySelectorAll("li.item")];
      rows.forEach(function (row) { row.classList.remove("group-title"); });
      rows.forEach(function (row) {
        if (row.classList.contains("child")) return;
        const next = nextItem(row);
        if (next && next.classList.contains("child") && isDone(next) === isDone(row)) {
          row.classList.add("group-title");
        }
      });
    }

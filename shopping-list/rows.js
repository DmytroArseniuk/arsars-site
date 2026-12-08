    function insertDraft(done) {
      const li = rowShell("");
      if (done) li.classList.add("done");
      const box = li.querySelector(".check");
      box.checked = done;
      wireRow(li, function () {
        li.classList.toggle("done", box.checked);
        if (box.checked) list.appendChild(li);
        else divider.before(li);
        updateEmpty();
      });
      if (done) list.appendChild(li);
      else divider.before(li);
      showList();
      if (done) divider.hidden = false;
      openEditor(li, false);
      return li;
    }

    function sectionKey(done) {
      return [...list.querySelectorAll("li.item")]
        .filter((item) => item.dataset.id && isDone(item) === done)
        .map((item) => item.dataset.id)
        .join(",");
    }

    function placeAtTop(li, done) {
      if (done) {
        if (divider.nextElementSibling !== li) divider.after(li);
        return;
      }
      const first = list.firstElementChild;
      if (first !== li) list.insertBefore(li, first);
    }

    function persistSection(done) {
      enqueue(sectionReorder(done));
      markGroupTitles();
      return Promise.resolve(true);
    }

    async function moveItem(id, done, afterId) {
      await load();
      const li = itemById(id);
      if (!li) return;
      if (afterId) {
        const anchor = itemById(afterId);
        if (anchor) anchor.after(li);
        else placeAtTop(li, done);
      } else {
        placeAtTop(li, done);
      }
      await persistSection(done);
      await load();
    }

    async function addItem(text) {
      let res;
      try {
        res = await api("/api/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: text })
        });
      } catch (error) {
        showError("Could not add the item.");
        return null;
      }
      if (res.ok === false) {
        showError(failureText("add the item", res.status));
        return null;
      }
      clearError();
      return res.json();
    }

    function saveRow(li, text) {
      const done = isDone(li) || li.classList.contains("done");
      const parentId = li.dataset.parentId ? actionId(li.dataset.parentId) : null;
      const unchanged = !!li.dataset.id && text === li.dataset.text;
      closeEditor(li, text);
      if (unchanged) return actionId(li.dataset.id);
      if (!li.dataset.id) {
        clientSeq += 1;
        const clientId = "c" + clientSeq;
        li.dataset.id = clientId;
        enqueue({ op: "add", client_id: clientId, text: text, purchased: done ? 1 : 0, parent_id: parentId });
        enqueue(sectionReorder(done));
        return clientId;
      }
      const oldId = actionId(li.dataset.id);
      clientSeq += 1;
      const clientId = "c" + clientSeq;
      li.dataset.id = clientId;
      enqueue({ op: "delete", id: oldId });
      enqueue({ op: "add", client_id: clientId, text: text, purchased: done ? 1 : 0, parent_id: parentId });
      enqueue(sectionReorder(isDone(li)));
      return clientId;
    }

    async function commitAndInsertBelow(li) {
      const input = li.querySelector(".editor");
      if (!input) return;
      const text = input.value.trim();
      suppressBlur = true;
      const id = await saveRow(li, text);
      if (id) {
        const anchor = itemById(id);
        if (anchor) insertDraft(isDone(anchor));
      }
      releaseBlur();
    }

    async function removeRow(li, focusNeighbor) {
      if (!li.isConnected) return;
      suppressBlur = true;
      const prevId = previousSavedId(li);
      const next = nextItem(li);
      const nextId = next && next.dataset.id ? Number(next.dataset.id) : null;
      const prevDraft = previousItem(li);
      if (li.dataset.id) enqueue({ op: "delete", id: actionId(li.dataset.id) });
      li.remove();
      updateEmpty();
      if (li.dataset.id) {
        if (focusNeighbor) {
          const target = (prevId && itemById(prevId)) || (nextId && itemById(nextId));
          if (target) openEditor(target, true);
        }
      } else {
        updateEmpty();
        if (focusNeighbor) {
          const target = (prevDraft && prevDraft.isConnected && prevDraft.classList.contains("item"))
            ? prevDraft
            : ((next && next.isConnected) ? next : null);
          if (target) openEditor(target, true);
        }
      }
      releaseBlur();
    }

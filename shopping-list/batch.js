    let pending = [];
    let batchTimer = null;
    let flushing = false;
    let clientSeq = 0;

    function actionId(value) {
      if (typeof value === "number") return value;
      const text = String(value);
      if (/^\d+$/.test(text)) return Number(text);
      return text;
    }

    function enqueue(action) {
      if (!action) return;
      pending.push(action);
      if (!batchTimer && !flushing) batchTimer = setTimeout(flushBatch, 1000);
    }

    function sectionReorder(done) {
      const items = [...list.querySelectorAll("li.item")]
        .filter(function (item) { return item.dataset.id && isDone(item) === done; })
        .map(function (item, index) { return { id: actionId(item.dataset.id), sort_order: index + 1 }; });
      if (!items.length) return null;
      return { op: "reorder", items: items };
    }

    function rewriteRef(value, ids) {
      if (typeof value === "string" && Object.prototype.hasOwnProperty.call(ids, value)) return ids[value];
      return value;
    }

    function rewriteAction(action, ids) {
      if (action.id != null) action.id = rewriteRef(action.id, ids);
      if (action.parent_id != null) action.parent_id = rewriteRef(action.parent_id, ids);
      if (Array.isArray(action.items)) {
        action.items.forEach(function (pair) { pair.id = rewriteRef(pair.id, ids); });
      }
    }

    async function flushBatch() {
      batchTimer = null;
      if (flushing) return;
      const actions = pending.splice(0, pending.length);
      if (!actions.length) return;
      flushing = true;
      let res;
      try {
        res = await api("/api/items/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ actions: actions })
        });
      } catch (error) {
        pending = [];
        showError("Could not save the list.");
        flushing = false;
        await load();
        return;
      }
      if (res.ok === false) {
        pending = [];
        showError(failureText("save the list", res.status));
        flushing = false;
        await load();
        return;
      }
      const body = await res.json();
      const ids = body.ids || {};
      Object.keys(ids).forEach(function (key) {
        const li = itemById(key);
        if (li) li.dataset.id = String(ids[key]);
      });
      list.querySelectorAll("li.item").forEach(function (li) {
        if (li.dataset.parentId && ids[li.dataset.parentId] != null) {
          li.dataset.parentId = String(ids[li.dataset.parentId]);
        }
      });
      pending.forEach(function (action) { rewriteAction(action, ids); });
      clearError();
      flushing = false;
      if (pending.length && !batchTimer) batchTimer = setTimeout(flushBatch, 1000);
    }

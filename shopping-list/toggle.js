    let applyingCheck = false;

    function nestedRow(row) {
      return row.classList.contains("child") || row.dataset.parentId != null;
    }

    function applyCheckSpan(rows, nowDone) {
      rows.forEach(function (row) {
        if (!row.isConnected) return;
        if (nowDone) list.appendChild(row);
        else divider.before(row);
        row.classList.toggle("done", nowDone);
        const input = row.querySelector(".check");
        if (input && input.checked !== nowDone) input.checked = nowDone;
      });
      const items = [...list.querySelectorAll("li.item")];
      divider.hidden = !items.some(isDone);
      markGroupTitles();
    }

    function toggleItem(id) {
      if (applyingCheck) return;
      const li = itemById(id);
      if (!li || li.dataset.spanLock === "1") return;
      const nowDone = !!li.querySelector(".check").checked;
      const sectionDone = isDone(li);
      const rows = [li];
      if (!nestedRow(li)) {
        let node = nextItem(li);
        while (node && isDone(node) === sectionDone && nestedRow(node)) {
          rows.push(node);
          node = nextItem(node);
        }
      }
      rows.forEach(function (row) { row.dataset.spanLock = "1"; });
      applyingCheck = true;
      applyCheckSpan(rows, nowDone);
      applyingCheck = false;
      if (li.dataset.id) {
        enqueue({ op: "toggle", id: actionId(li.dataset.id), purchased: nowDone ? 1 : 0 });
        enqueue(sectionReorder(true));
        enqueue(sectionReorder(false));
      }
      requestAnimationFrame(function () {
        applyingCheck = true;
        applyCheckSpan(rows, nowDone);
        applyingCheck = false;
      });
    }

    async function deleteItem(id) {
      const li = itemById(id);
      if (li) await removeRow(li, false);
    }

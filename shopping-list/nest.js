    function wireRow(li, onCheck) {
      wireZones(li);
      const box = li.querySelector(".check");
      box.addEventListener("pointerdown", function () { delete li.dataset.spanLock; });
      box.addEventListener("change", onCheck);
      li.querySelector(".headline").addEventListener("click", function () {
        if (li.dataset.swiped === "1") {
          delete li.dataset.swiped;
          return;
        }
        openEditor(li, true);
      });
    }

    function parentForNest(li) {
      let above = previousItem(li);
      while (above && above.classList.contains("child") && isDone(above) === isDone(li)) {
        above = previousItem(above);
      }
      if (above && above.dataset.id && isDone(above) === isDone(li) && !above.classList.contains("child")) {
        return actionId(above.dataset.id);
      }
      return 0;
    }

    function assignParent(li) {
      const parentId = parentForNest(li);
      if (li.classList.contains("child") && String(li.dataset.parentId) === String(parentId)) return;
      li.dataset.parentId = String(parentId);
      li.classList.add("child");
      markGroupTitles();
      if (!li.dataset.id) return;
      enqueue({ op: "parent", id: actionId(li.dataset.id), parent_id: parentId });
    }

    function clearParent(li) {
      if (!li.classList.contains("child") && !li.dataset.parentId) return;
      delete li.dataset.parentId;
      li.classList.remove("child");
      markGroupTitles();
      if (!li.dataset.id) return;
      enqueue({ op: "parent", id: actionId(li.dataset.id), parent_id: null });
    }

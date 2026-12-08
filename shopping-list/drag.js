    let drag = null;

    const NEST_PX = 28;

    function restIndent(row, px) {
      row.classList.remove("following");
      row.style.paddingLeft = px + "px";
      return new Promise(function (resolve) { setTimeout(resolve, 180); });
    }

    function restShift(row, px) {
      row.classList.remove("following");
      row.style.transform = "translateX(" + px + "px)";
      return new Promise(function (resolve) { setTimeout(resolve, 180); });
    }

    function wireZones(li) {
      const row = li.querySelector(".row");
      let gesture = null;
      function release(event) {
        if (typeof row.hasPointerCapture === "function" && row.hasPointerCapture(event.pointerId)) {
          row.releasePointerCapture(event.pointerId);
        }
      }
      row.addEventListener("pointerdown", function (event) {
        if (event.button !== 0 || drag || gesture) return;
        if (event.target.closest(".check, .editor")) return;
        const rect = row.getBoundingClientRect();
        const zone = event.clientX < rect.left + rect.width / 2 ? "group" : "delete";
        if (event.target.closest(".drag")) event.preventDefault();
        gesture = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          lastX: event.clientX,
          lastY: event.clientY,
          zone: zone,
          mode: null,
          base: li.classList.contains("child") ? NEST_PX : 0,
          onHandle: !!event.target.closest(".drag")
        };
      });
      row.addEventListener("pointermove", function (event) {
        if (!gesture || gesture.id !== event.pointerId || gesture.mode === "vertical") return;
        gesture.lastX = event.clientX;
        gesture.lastY = event.clientY;
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        if (!gesture.mode) {
          if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
          if (Math.abs(dy) >= Math.abs(dx)) {
            if (gesture.onHandle && gesture.zone === "group") {
              gesture.mode = "vertical";
              row.classList.remove("following");
              row.style.paddingLeft = "";
              row.style.transform = "";
              startDrag(event, li);
            } else {
              gesture = null;
            }
            return;
          }
          gesture.mode = "horizontal";
          try { row.setPointerCapture(event.pointerId); } catch (error) { /* pointer already gone */ }
        }
        row.classList.add("following");
        if (gesture.zone === "delete") {
          if (dx < -8) event.preventDefault();
          row.style.transform = "translateX(" + Math.min(0, dx) + "px)";
          return;
        }
        event.preventDefault();
        row.style.paddingLeft = Math.max(0, Math.min(56, gesture.base + dx)) + "px";
      }, { passive: false });
      function endZone(event) {
        if (!gesture || gesture.id !== event.pointerId) return;
        const current = gesture;
        gesture = null;
        release(event);
        if (current.mode !== "horizontal") return;
        const dx = current.lastX - current.x;
        const dy = current.lastY - current.y;
        li.dataset.swiped = "1";
        if (current.zone === "delete") {
          if (dx < -72 && Math.abs(dx) > Math.abs(dy)) {
            restShift(row, -li.getBoundingClientRect().width).then(function () { removeRow(li, false); });
            return;
          }
          restShift(row, 0).then(function () { row.style.transform = ""; });
          return;
        }
        if (dx > 48 && dx > Math.abs(dy)) {
          restIndent(row, NEST_PX).then(function () {
            li.classList.add("child");
            row.style.paddingLeft = "";
            assignParent(li);
          });
          return;
        }
        if (dx < -48 && Math.abs(dx) > Math.abs(dy)) {
          restIndent(row, 0).then(function () {
            li.classList.remove("child");
            row.style.paddingLeft = "";
            clearParent(li);
          });
          return;
        }
        restIndent(row, current.base).then(function () { row.style.paddingLeft = ""; });
      }
      row.addEventListener("pointerup", endZone);
      row.addEventListener("pointercancel", endZone);
    }

    function startDrag(event, li) {
      if (drag) return;
      const rect = li.getBoundingClientRect();
      const placeholder = document.createElement("li");
      placeholder.className = "slot";
      placeholder.style.height = rect.height + "px";
      const doneSection = isDone(li);
      const before = sectionKey(doneSection);
      li.before(placeholder);
      document.body.appendChild(li);
      li.classList.add("lifting");
      li.style.width = rect.width + "px";
      li.style.height = rect.height + "px";
      li.style.left = rect.left + "px";
      li.style.top = rect.top + "px";
      drag = {
        pointerId: event.pointerId,
        li: li,
        placeholder: placeholder,
        doneSection: doneSection,
        before: before,
        dx: event.clientX - rect.left,
        dy: event.clientY - rect.top,
        settled: false
      };
      document.body.classList.add("dragging");
    }

    function placeSlot(clientY) {
      const placeholder = drag.placeholder;
      const candidates = [...list.querySelectorAll("li.item")].filter((item) => isDone(item) === drag.doneSection);
      if (!candidates.length) return;
      let target = null;
      for (let i = 0; i < candidates.length; i += 1) {
        const bounds = candidates[i].getBoundingClientRect();
        if (clientY < bounds.top + bounds.height / 2) {
          target = candidates[i];
          break;
        }
      }
      if (target) {
        if (placeholder.nextElementSibling !== target) target.before(placeholder);
      } else {
        const last = candidates[candidates.length - 1];
        if (placeholder.previousElementSibling !== last) last.after(placeholder);
      }
    }

    function autoScroll(clientY) {
      const bounds = listWrap.getBoundingClientRect();
      if (clientY < bounds.top + 32) listWrap.scrollTop -= 14;
      else if (clientY > bounds.bottom - 32) listWrap.scrollTop += 14;
    }

    function clearLift(li) {
      li.classList.remove("lifting");
      li.style.left = "";
      li.style.top = "";
      li.style.width = "";
      li.style.height = "";
      li.style.transform = "";
      li.style.transition = "";
    }

    function finishDrag() {
      if (!drag || drag.settled) return;
      drag.settled = true;
      const current = drag;
      const dest = current.placeholder.getBoundingClientRect();
      current.li.style.transition = "top 140ms ease, transform 140ms ease";
      current.li.style.top = dest.top + "px";
      current.li.style.transform = "scale(1)";
      setTimeout(function () {
        if (current.placeholder.isConnected) current.placeholder.replaceWith(current.li);
        list.querySelectorAll("li.slot").forEach((node) => node.remove());
        clearLift(current.li);
        document.body.classList.remove("dragging");
        const changed = sectionKey(current.doneSection) !== current.before;
        if (drag === current) drag = null;
        if (changed) persistSection(current.doneSection);
      }, 150);
    }

    document.addEventListener("pointermove", function (event) {
      if (!drag || drag.settled || event.pointerId !== drag.pointerId) return;
      event.preventDefault();
      drag.li.style.top = (event.clientY - drag.dy) + "px";
      autoScroll(event.clientY);
      placeSlot(event.clientY);
    }, { passive: false });

    document.addEventListener("pointerup", function (event) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      finishDrag();
    });

    document.addEventListener("pointercancel", function (event) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      finishDrag();
    });

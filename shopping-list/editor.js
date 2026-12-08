    function releaseBlur() {
      queueMicrotask(function () { suppressBlur = false; });
    }

    function focusEditor(li, atEnd) {
      const input = li.querySelector(".editor");
      if (!input) return;
      input.focus();
      if (atEnd) {
        const end = input.value.length;
        input.setSelectionRange(end, end);
      }
    }

    function closeEditor(li, text) {
      const input = li.querySelector(".editor");
      if (input) input.remove();
      const span = li.querySelector(".headline");
      span.hidden = false;
      span.textContent = text;
      li.classList.remove("editing");
      li.dataset.text = text;
      setLabels(li, text);
    }

    function openEditor(li, atEnd) {
      if (li.classList.contains("editing")) {
        focusEditor(li, atEnd);
        return;
      }
      const span = li.querySelector(".headline");
      const input = document.createElement("input");
      input.type = "text";
      input.className = "editor";
      input.name = "shopping-item";
      input.value = span.textContent;
      input.autocomplete = "one-time-code";
      input.autocapitalize = "off";
      input.spellcheck = false;
      input.setAttribute("autocorrect", "off");
      input.enterKeyHint = "next";
      input.setAttribute("aria-label", span.textContent ? "Edit " + span.textContent : "New item");
      span.hidden = true;
      span.after(input);
      li.classList.add("editing");
      input.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          commitAndInsertBelow(li);
        }
      });
      input.addEventListener("blur", function (event) {
        if (suppressBlur || !li.classList.contains("editing")) return;
        if (event.relatedTarget && event.relatedTarget.id === "fab") return;
        saveRow(li, input.value.trim());
      });
      focusEditor(li, atEnd);
    }

const LIST_SQL =
  "SELECT id, text, purchased, created_at, sort_order, parent_id FROM items ORDER BY sort_order ASC, id ASC";

const ADD_SQL =
  "INSERT INTO items (text, purchased, sort_order, parent_id) VALUES (?1, 0, COALESCE((SELECT MAX(sort_order) FROM items), 0) + 1, NULL) RETURNING id, text, purchased, created_at, sort_order, parent_id";

const TOGGLE_SQL =
  "UPDATE items SET purchased = CASE purchased WHEN 0 THEN 1 WHEN 1 THEN 0 ELSE purchased END WHERE id = ?1 RETURNING id, text, purchased, created_at, sort_order, parent_id";

const FOLLOW_PURCHASED_SQL = "UPDATE items SET purchased = ?1 WHERE id = ?2";

const ITEM_PARENT_SQL = "SELECT id, parent_id FROM items WHERE id = ?1";

const PARENT_SQL = "UPDATE items SET parent_id = ?1 WHERE id = ?2";

const DELETE_SQL = "DELETE FROM items WHERE id = ?1";

const INSERT_BATCH_SQL =
  "INSERT INTO items (text, purchased, sort_order, parent_id) VALUES (?1, ?2, ?3, ?4) RETURNING id";

const UPDATE_BATCH_SQL =
  "UPDATE items SET text = ?1, purchased = ?2, sort_order = ?3, parent_id = ?4 WHERE id = ?5";

const REORDER_SQL = "UPDATE items SET sort_order = ?1 WHERE id = ?2";

export function empty(status) {
  return new Response("", { status });
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function isInteger(value) {
  return Number.isInteger(value);
}

function byOrder(a, b) {
  if (Number(a.sort_order) !== Number(b.sort_order)) return Number(a.sort_order) - Number(b.sort_order);
  return Number(a.id) - Number(b.id);
}

function visualItems(items) {
  return items.filter((item) => Number(item.purchased) !== 1).sort(byOrder)
    .concat(items.filter((item) => Number(item.purchased) === 1).sort(byOrder));
}

function findRow(items, ref) {
  if (isInteger(ref)) return items.find((item) => item.id === ref) || null;
  if (typeof ref === "string" && ref !== "") return items.find((item) => item.client_id === ref) || null;
  return null;
}

function parentValue(row) {
  return isInteger(row.parent_id) ? row.parent_id : null;
}

function applyBatchActions(items, actions) {
  let tempId = -1;
  for (const action of actions) {
    if (!action || typeof action.op !== "string") return false;
    if (action.op === "add") {
      if (typeof action.client_id !== "string" || action.client_id === "") return false;
      if (items.some((item) => item.client_id === action.client_id)) return false;
      if (typeof action.text !== "string") return false;
      const purchased = action.purchased === undefined ? 0 : action.purchased;
      if (purchased !== 0 && purchased !== 1) return false;
      let parent = null;
      if (action.parent_id === 0) {
        parent = 0;
      } else if (action.parent_id != null) {
        const parentRow = findRow(items, action.parent_id);
        if (!parentRow || parentRow.parent_id != null) return false;
        parent = parentRow.client_id || parentRow.id;
      }
      const sort = items.reduce((max, item) => Math.max(max, Number(item.sort_order) || 0), 0) + 1;
      items.push({
        id: tempId,
        client_id: action.client_id,
        text: action.text.trim(),
        purchased,
        created_at: null,
        sort_order: sort,
        parent_id: parent,
        isNew: true,
      });
      tempId -= 1;
      continue;
    }
    if (action.op === "toggle") {
      const row = findRow(items, action.id);
      if (!row) return false;
      const previous = row.purchased;
      if (action.purchased === 0 || action.purchased === 1) row.purchased = action.purchased;
      else if (action.purchased !== undefined) return false;
      else row.purchased = Number(previous) === 1 ? 0 : 1;
      const visual = visualItems(items.map((item) => (
        item === row ? { ...item, purchased: previous } : item
      )));
      const index = visual.findIndex((item) => item.id === row.id && item.client_id === row.client_id);
      if (row.parent_id == null) {
        for (let i = index + 1; i < visual.length; i += 1) {
          if (visual[i].parent_id == null) break;
          if (Number(visual[i].purchased) !== Number(previous)) break;
          const live = items.find((item) => item.id === visual[i].id && item.client_id === visual[i].client_id);
          if (live) live.purchased = row.purchased;
        }
      }
      continue;
    }
    if (action.op === "parent") {
      if (!action || !Object.prototype.hasOwnProperty.call(action, "parent_id")) return false;
      const row = findRow(items, action.id);
      if (!row) return false;
      if (action.parent_id == null) {
        row.parent_id = null;
        continue;
      }
      if (action.parent_id === 0) {
        row.parent_id = 0;
        continue;
      }
      const parentRow = findRow(items, action.parent_id);
      if (!parentRow || parentRow === row || parentRow.parent_id != null) return false;
      row.parent_id = parentRow.client_id || parentRow.id;
      continue;
    }
    if (action.op === "delete") {
      const index = items.findIndex((item) => findRow([item], action.id));
      if (index < 0) return false;
      items.splice(index, 1);
      continue;
    }
    if (action.op === "reorder") {
      if (!Array.isArray(action.items)) return false;
      for (const pair of action.items) {
        if (!pair || !isInteger(pair.sort_order)) return false;
        const row = findRow(items, pair.id);
        if (!row) return false;
        row.sort_order = pair.sort_order;
      }
      continue;
    }
    return false;
  }
  return true;
}

async function writeBatch(env, original, items) {
  const kept = new Set(items.filter((item) => !item.isNew).map((item) => item.id));
  const statements = [];
  for (const old of original) {
    if (!kept.has(old.id)) statements.push(env.DB.prepare(DELETE_SQL).bind(old.id));
  }
  const newRows = items.filter((item) => item.isNew);
  for (const row of newRows) {
    statements.push(env.DB.prepare(INSERT_BATCH_SQL).bind(row.text, row.purchased, row.sort_order, parentValue(row)));
  }
  for (const row of items) {
    if (row.isNew) continue;
    statements.push(env.DB.prepare(UPDATE_BATCH_SQL).bind(
      row.text,
      row.purchased,
      row.sort_order,
      parentValue(row),
      row.id
    ));
  }
  const created = {};
  if (statements.length > 0) {
    const results = await env.DB.batch(statements);
    const insertAt = original.filter((old) => !kept.has(old.id)).length;
    newRows.forEach((row, index) => {
      const id = results[insertAt + index].results[0].id;
      row.id = id;
      row.isNew = false;
      created[row.client_id] = id;
    });
  }
  const parentFixes = [];
  for (const row of items) {
    if (typeof row.parent_id !== "string") continue;
    const parent = items.find((item) => item.client_id === row.parent_id);
    if (!parent || !isInteger(parent.id)) return null;
    row.parent_id = parent.id;
    parentFixes.push(env.DB.prepare(PARENT_SQL).bind(parent.id, row.id));
  }
  if (parentFixes.length > 0) await env.DB.batch(parentFixes);
  return created;
}

async function readJson(request) {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false, value: null };
  }
}

export async function handleItems(request, env, pathname) {
  if (request.method === "GET" && pathname === "/api/items") {
      const result = await env.DB.prepare(LIST_SQL).all();
      return json(result.results ?? []);
    }

    if (request.method === "POST" && pathname === "/api/items") {
      const body = await readJson(request);
      const text = body.ok && typeof body.value?.text === "string" ? body.value.text.trim() : null;
      if (text === null) return empty(400);
      const row = await env.DB.prepare(ADD_SQL).bind(text).first();
      return json(row, 201);
    }

    if (request.method === "POST" && pathname === "/api/items/batch") {
      const body = await readJson(request);
      const actions = body.value && body.value.actions;
      if (!body.ok || !Array.isArray(actions)) return empty(400);
      if (actions.length === 0) return json({ ids: {} });
      const listed = await env.DB.prepare(LIST_SQL).all();
      const original = (listed.results ?? []).map((row) => ({ ...row, client_id: null, isNew: false }));
      const items = original.map((row) => ({ ...row }));
      if (!applyBatchActions(items, actions)) return empty(400);
      const ids = await writeBatch(env, original, items);
      if (!ids) return empty(400);
      return json({ ids });
    }

    if (request.method === "POST" && pathname === "/api/items/reorder") {
      const body = await readJson(request);
      const pairs = body.value;
      if (!body.ok || !Array.isArray(pairs)) return empty(400);
      if (pairs.some((item) => !item || !isInteger(item.id) || !isInteger(item.sort_order))) {
        return empty(400);
      }
      if (pairs.length === 0) return empty(200);
      try {
        await env.DB.batch(pairs.map((item) => env.DB.prepare(REORDER_SQL).bind(item.sort_order, item.id)));
      } catch {
        return empty(500);
      }
      return empty(200);
    }

    const parentRoute = pathname.match(/^\/api\/items\/(\d+)\/parent$/);
    if (request.method === "POST" && parentRoute) {
      const id = Number(parentRoute[1]);
      const body = await readJson(request);
      if (!body.ok || !body.value || !Object.prototype.hasOwnProperty.call(body.value, "parent_id")) {
        return empty(400);
      }
      const parentId = body.value.parent_id;
      if (parentId !== null && !isInteger(parentId)) return empty(400);
      if (parentId === id) return empty(400);
      const self = await env.DB.prepare(ITEM_PARENT_SQL).bind(id).first();
      if (!self) return empty(404);
      if (parentId !== null && parentId !== 0) {
        const parent = await env.DB.prepare(ITEM_PARENT_SQL).bind(parentId).first();
        if (!parent || parent.parent_id != null) return empty(400);
      }
      await env.DB.prepare(PARENT_SQL).bind(parentId, id).run();
      return empty(200);
    }

    const toggle = pathname.match(/^\/api\/items\/(\d+)\/toggle$/);
    if (request.method === "POST" && toggle) {
      const row = await env.DB.prepare(TOGGLE_SQL).bind(Number(toggle[1])).first();
      if (!row) return empty(404);
      const listed = await env.DB.prepare(LIST_SQL).all();
      const items = listed.results ?? [];
      const previousPurchased = row.purchased === 1 ? 0 : 1;
      const before = items.map((item) => (
        item.id === row.id ? { ...item, purchased: previousPurchased } : item
      ));
      const byOrder = (a, b) => Number(a.sort_order) - Number(b.sort_order) || Number(a.id) - Number(b.id);
      const visual = before.filter((item) => Number(item.purchased) !== 1).sort(byOrder)
        .concat(before.filter((item) => Number(item.purchased) === 1).sort(byOrder));
      const index = visual.findIndex((item) => item.id === row.id);
      const follow = [];
      if (row.parent_id == null) {
        for (let i = index + 1; i < visual.length; i += 1) {
          if (visual[i].parent_id == null) break;
          if (Number(visual[i].purchased) !== previousPurchased) break;
          follow.push(visual[i].id);
        }
      }
      if (follow.length > 0) {
        await env.DB.batch(
          follow.map((id) => env.DB.prepare(FOLLOW_PURCHASED_SQL).bind(row.purchased, id))
        );
      }
      return json(row);
    }

    const item = pathname.match(/^\/api\/items\/(\d+)$/);
    if (request.method === "DELETE" && item) {
      await env.DB.prepare(DELETE_SQL).bind(Number(item[1])).run();
      return empty(200);
    }

  return null;
}

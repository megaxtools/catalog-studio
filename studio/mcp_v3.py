"""ابزارهای MCP نسخه‌ی ۳: خودروها (مشخصات، مجموعه‌ها، سازگاری)، دسته‌بندی‌ها و روابط، کاتالوگ خدمات و پکیج‌ها (سه لایه، قیمت،
قیمت استانی، خروجی، انتشار) و پرونده‌ی خودرو. همه فقط HTTP API استودیو را صدا می‌زنند و با خاموش شدن ماژول پنهان می‌شوند."""
from __future__ import annotations

from .mcp_core import B, I, O, S, p, tool

ARR = {"type": "array"}
KIND = p({"type": "string", "enum": ["service", "package"]}, "Catalog kind: service or package")
RULE_DESC = ('Compatibility rule: {"mode":"all"} | {"mode":"none"} | {"mode":"set","set_ids":[N,...]} (one or more vehicle groups, union) | {"mode":"derived"} (packages: intersection '
             'of required services) | {"mode":"rules","groups":[[cond,...],...],"exclude":[cond,...]} — OR between groups, AND inside a group. '
             'cond: {"t":"dim","k":"body","v":["pick-up"]} (classification slugs from list_vehicle_attributes) | {"t":"attr","k":"transmission",'
             '"v":["اتوماتیک"]} or numeric {"t":"attr","k":"year_from","op":">=","v":["2015"]} | {"t":"veh","v":[{"l":"b|m|t","id":N} or '
             '{"l":"m","slug":"peugeot/206"}]} | {"t":"set","v":[group ids]} (member of any of these groups; groups nest). Generic «سایر مدل‌ها» models only match explicit model/trim picks.')


def _q(a: dict, *keys) -> dict:
    return {k: a[k] for k in keys if a.get(k) not in (None, "")}


# ---------------------------------------------------------------------------
# خودروها
# ---------------------------------------------------------------------------

@tool("vehicles_search", "Vehicle units (each trim, or a model without trims) with their classifications and technical attributes, each value "
      "with its source (file row, manual, AI proposal, inherited from model/brand). Filter by text, brand/model id, attribute values "
      "(filters={'body':'suv','transmission':'اتوماتیک'}) or gaps (gap=attrs|dims|proposed).",
      {"q": p(S, "Search text (Persian or English, brand/model/trim)"), "brand_id": p(I, "Brand id"), "model_id": p(I, "Model id"),
       "filters": p(O, "{attribute_key: value or comma-separated values}"), "gap": p(S, "attrs | dims | proposed"),
       "page": p(I, "Page"), "size": p(I, "Page size, max 500")}, module="vehicle_specs")
def _vs(api, a):
    params = _q(a, "q", "brand_id", "model_id", "gap", "page", "size")
    params.setdefault("size", 20)
    for k, v in (a.get("filters") or {}).items():
        params[f"dim.{k}"] = v
    res = api.get("/api/v3/vehicles", **params)
    res["items"] = [_unit(u) for u in res["items"]]
    return res


def _unit(u: dict) -> dict:
    """نمای فشرده‌ی واحد خودرو برای ایجنت: فقط مقدارهای پر، با منبع."""
    vals = {s["key"]: s["display"] + ("" if s["status"] == "ok" else " (پیشنهاد)") + (f" ← {s['from']}" if s["from"] != "trim" and u.get("trim_id") else "")
            for s in u["spec"] if s["value"] not in (None, "")}
    return {k: u[k] for k in ("key", "title", "path", "brand_id", "model_id", "trim_id", "generic", "completeness")} | {"values": vals}


@tool("vehicle_profile", "Full vehicle file for one unit key (t<id> or m<id>, from vehicles_search): spec values with sources, compatible "
      "services and packages with the price for THIS vehicle (province optional, e.g. tehran), compatible products of the product pipeline, "
      "and dependency warnings (empty attributes that keep dependent records away).",
      {"unit": p(S, "Unit key, e.g. t120 or m51"), "province": p(S, "Province slug for provincial prices")}, ["unit"], module="catalog3")
def _vp(api, a):
    res = api.get(f"/api/v3/vehicles/{a['unit']}/profile", **_q(a, "province"))
    res["unit"] = _unit(res["unit"])
    return res


@tool("list_vehicle_attributes", "Vehicle classifications (kind=dim: body, carwash, inspection, economic, origin, group … with their value "
      "slugs) and technical attributes (kind=attr: year_from, fuel, transmission, cylinders, …) with how many units have a value.",
      {"kind": p(S, "dim | attr")}, module="vehicle_specs")
def _lva(api, a):
    return api.get("/api/v3/vehicle-attributes", **_q(a, "kind"))


@tool("vehicle_attribute_define", "Create or edit a classification (kind=dim) or technical attribute (kind=attr). type: enum|number|bool|text; "
      "level: brand|model|trim (default level of values); options for enum attributes.",
      {"key": p(S, "English key"), "name": p(S, "Persian name"), "kind": p(S, "dim | attr"), "type": p(S, "enum|number|bool|text"),
       "unit": p(S, "Unit"), "level": p(S, "brand|model|trim"), "options": p(ARR, "Allowed values for enum attributes"), "hint": p(S, "Help text")},
      ["key"], write=True, module="vehicle_specs")
def _vad(api, a):
    return api.post("/api/v3/vehicle-attributes", a)


@tool("vehicle_attribute_delete", "Delete (soft) a classification or technical attribute. Stored values are kept for restore; rules using it "
      "stop matching. Ask the user before deleting.", {"key": p(S, "Attribute key")}, ["key"], destructive=True, module="vehicle_specs")
def _vadel(api, a):
    return api.delete(f"/api/v3/vehicle-attributes/{a['key']}")


@tool("vehicle_classification_value", "Add, rename, merge or delete a value of a classification. Merge (id + merge_into) moves every vehicle "
      "of the source value to the target (e.g. an outlier economic class into «لوکس»). delete=true (with id) removes the value and clears it "
      "on its vehicles; ask the user first.",
      {"key": p(S, "Classification key"), "id": p(I, "Existing value id (rename/merge/delete)"), "name": p(S, "Persian name"),
       "name_en": p(S, "English name"), "slug": p(S, "Slug"), "merge_into": p(I, "Target value id"), "delete": p(B, "Delete this value")},
      ["key"], write=True, module="vehicle_specs")
def _vcv(api, a):
    return api.post(f"/api/v3/vehicle-attributes/{a['key']}/values", {k: v for k, v in a.items() if k != "key"})


@tool("vehicle_set_values", "Set classification/attribute values on a brand, model or trim (values inherit brand → model → trim). Empty value "
      "removes it (back to inheritance). Never invent technical specs: give source_ref (where the value came from). Values from an AI "
      "should use status=proposed so a human approves them (vehicle_approve_values).",
      {"level": p(S, "brand | model | trim"), "id": p(I, "Brand/model/trim id (from vehicles_search)"), "values": p(O, "{key: value}"),
       "source": p(S, "manual | file | ai"), "source_ref": p(S, "Source of the value"), "confidence": p(S, "low|mid|high"),
       "status": p(S, "ok | proposed")}, ["level", "id", "values"], write=True, module="vehicle_specs")
def _vsv(api, a):
    return api.post(f"/api/v3/vehicles/{a['level']}/{a['id']}/attrs", _q(a, "values", "source", "source_ref", "confidence", "status"))


@tool("vehicle_approve_values", "Approve proposed (AI) attribute values: items=[{level, id, key}]. Without items lists pending proposals.",
      {"items": p(ARR, "[{level, id, key}]")}, write=True, module="vehicle_specs")
def _vav(api, a):
    if not a.get("items"):
        return api.get("/api/v3/vehicles/pending")
    return api.post("/api/v3/vehicles/approve", {"items": a["items"]})


@tool("compat_preview", "Evaluate a compatibility rule: matching vehicle count, readable Persian sentence, sample names and dependency warnings. "
      + RULE_DESC, {"rule": p(O, "Compatibility rule")}, ["rule"], module="vehicle_specs")
def _cp(api, a):
    return api.post("/api/v3/compat/preview", {"rule": a["rule"]})


@tool("vehicle_sets", "Vehicle groups (named reusable compatibility rules). Groups nest: a group's rule may include other groups "
      "({mode:'set', set_ids:[..]} = union of groups, or a condition {t:'set', v:[group ids]} inside rules); cycles are refused. "
      "Without arguments lists them (with children/parents); with name+rule creates; with id updates (records and parent groups that "
      "reference it follow the change); id+usage=true shows where it is used; delete=true removes (force=true even if used).",
      {"id": p(I, "Group id"), "name": p(S, "Name"), "description": p(S, "Description"), "rule": p(O, RULE_DESC), "delete": p(B, "Delete"),
       "force": p(B, "Delete even if used"), "usage": p(B, "Show usage")},
      module="vehicle_specs")
def _vsets(api, a):
    if a.get("id") and a.get("delete"):
        return api.delete(f"/api/v3/vehicle-sets/{a['id']}" + ("?force=1" if a.get("force") else ""))
    if a.get("id") and a.get("usage"):
        return api.get(f"/api/v3/vehicle-sets/{a['id']}")
    if a.get("id"):
        return api.put(f"/api/v3/vehicle-sets/{a['id']}", _q(a, "name", "description", "rule"))
    if a.get("name"):
        return api.post("/api/v3/vehicle-sets", _q(a, "name", "description", "rule"))
    return api.get("/api/v3/vehicle-sets")


# ---------------------------------------------------------------------------
# دسته‌بندی‌ها و روابط
# ---------------------------------------------------------------------------

@tool("taxonomy_tree", "Category trees: business (business groups → sub-categories; home of services and packages), product (product groups → "
      "product categories), seller (seller types). Each node has id, slug, aliases, image and usage counts.",
      {"tree": p({"type": "string", "enum": ["business", "product", "seller"]}, "Tree")}, ["tree"], module="taxonomy")
def _txt(api, a):
    return api.get(f"/api/v3/taxonomy/tree/{a['tree']}")


@tool("taxonomy_upsert", "Create a node (kind group|category|pgroup|pcat|seller, name, slug, parent_id for category/pcat) or edit one (id + "
      "fields). Changing a slug keeps the old one as an alias so exports never break.",
      {"id": p(I, "Node id to edit"), "kind": p(S, "group|category|pgroup|pcat|seller"), "name": p(S, "Persian name"), "slug": p(S, "English slug"),
       "parent_id": p(I, "Parent group id"), "aliases": p(ARR, "Other names"), "description": p(S, "Description"), "seo": p(S, "SEO text"),
       "image": p(S, "Feature image")}, write=True, module="taxonomy")
def _txu(api, a):
    if a.get("id"):
        return api.call("PATCH", f"/api/v3/taxonomy/{a['id']}", {k: v for k, v in a.items() if k != "id"})
    return api.post("/api/v3/taxonomy", a)


@tool("taxonomy_move", "Move a sub-category under another group (its services move with it) or change order.",
      {"id": p(I, "Node id"), "parent_id": p(I, "New parent group id"), "sort": p(I, "Order")}, ["id"], write=True, module="taxonomy")
def _txm(api, a):
    return api.post(f"/api/v3/taxonomy/{a['id']}/move", _q(a, "parent_id", "sort"))


@tool("taxonomy_merge", "Merge node id into another node of the same kind: linked services/packages, children and relations move; the old slug "
      "becomes an alias.", {"id": p(I, "Source node"), "into": p(I, "Target node")}, ["id", "into"], destructive=True, module="taxonomy")
def _txg(api, a):
    return api.post(f"/api/v3/taxonomy/{a['id']}/merge", {"into": a["into"]})


@tool("relation_list", "Relation types (consumes, installs, equipment, cross_sell, seller_basket, seller_adjacent, related, …) with origin, "
      "logic and counts; with type or node_id lists actual relations.",
      {"type": p(S, "Relation type key"), "node_id": p(I, "Node id")}, module="taxonomy")
def _rl(api, a):
    if a.get("type") or a.get("node_id"):
        return api.get("/api/v3/relations", **_q(a, "type", "node_id"))
    return api.get("/api/v3/relation-types")


@tool("relation_upsert", "Add a relation between two taxonomy nodes (a_id → b_id) of a relation type, or delete one (id + delete=true).",
      {"type": p(S, "Relation type key"), "a_id": p(I, "From node"), "b_id": p(I, "To node"), "id": p(I, "Relation id"), "delete": p(B, "Delete")},
      write=True, module="taxonomy")
def _ru(api, a):
    if a.get("delete"):
        return api.delete(f"/api/v3/relations/{a['id']}")
    return api.post("/api/v3/relations", _q(a, "type", "a_id", "b_id"))


# ---------------------------------------------------------------------------
# کاتالوگ خدمات و پکیج‌ها
# ---------------------------------------------------------------------------

@tool("catalog_overview", "Services and packages catalog (v3): browse tree group → sub-category with counts of records in the catalog and in the "
      "workshop. Records have 3 layers: raw (immutable source), workshop draft (edited), catalog version (immutable release JSON sent to the "
      "admin panel). Stages: raw, editing, review, fix, ready, catalog. The current services.json/service-packages.json are release r1.",
      {"kind": KIND}, ["kind"], module="catalog3")
def _co(api, a):
    return {"browse": api.get(f"/api/v3/catalog/{a['kind']}/browse"), "releases": api.get(f"/api/v3/catalog/{a['kind']}/releases")[:5]}


@tool("catalog_list", "List services or packages with stage, origin, category, compatibility count/text, price summary and whether the workshop "
      "has unpublished changes.", {"kind": KIND, "stage": p(S, "Stage"), "group_id": p(I, "Business group"), "category_id": p(I, "Sub-category"),
                                   "q": p(S, "Search"), "unpublished": p(B, "Only records with unpublished changes"), "page": p(I, "Page"),
                                   "size": p(I, "Page size")}, ["kind"], module="catalog3")
def _cl(api, a):
    params = _q(a, "stage", "group_id", "category_id", "q", "page", "size")
    if a.get("unpublished"):
        params["unpublished"] = 1
    return api.get(f"/api/v3/catalog/{a['kind']}", **params)


@tool("catalog_get", "One service/package with all views: final (catalog JSON of the latest release), draft (workshop as panel JSON), record "
      "layers (values, compat rule, price layer, components, images), raw source rows, diff (draft vs final), readiness checks and relations.",
      {"kind": KIND, "id": p(S, "Record id or slug")}, ["kind", "id"], module="catalog3")
def _cg(api, a):
    return api.get(f"/api/v3/catalog/{a['kind']}/{a['id']}")


@tool("catalog_save", "Create (no id) or edit a workshop draft. Edits never change the catalog version until the next release. Fields: title, "
      "slug, category_id (services), group_id (packages), values {field: value} (null removes), compat (rule), price {items:[{id, role, model, "
      "values, axis, rows, provinces}], offer:{...}}, components {services:[{slug,name,required}], products:[...]}, images [{key}]. "
      + RULE_DESC, {"kind": KIND, "id": p(S, "Record id or slug (omit to create)"), "title": p(S, "Title"), "slug": p(S, "Slug"),
                   "category_id": p(I, "Sub-category id"), "group_id": p(I, "Group id"), "values": p(O, "Field values"), "compat": p(O, "Rule"),
                   "price": p(O, "Price layer"), "components": p(O, "Package components"), "images": p(ARR, "Images"), "note": p(S, "Revision note")},
      ["kind"], write=True, module="catalog3")
def _cs(api, a):
    body = {k: v for k, v in a.items() if k not in ("kind", "id")}
    if a.get("id"):
        return api.call("PATCH", f"/api/v3/catalog/{a['kind']}/{a['id']}", body)
    return api.post(f"/api/v3/catalog/{a['kind']}", body)


@tool("catalog_stage", "Move records to a stage: editing, review, fix or ready (ready runs readiness checks; catalog is set only by a release).",
      {"kind": KIND, "ids": p(ARR, "Record ids"), "stage": p(S, "editing|review|fix|ready"), "force": p(B, "Skip readiness checks")},
      ["kind", "ids", "stage"], write=True, module="catalog3")
def _cst(api, a):
    return api.post(f"/api/v3/catalog/{a['kind']}/stage", _q(a, "ids", "stage", "force"))


@tool("catalog_set_status", "Set the availability status of services or packages: active (offered), draft, inactive (temporarily not offered), "
      "needs_edit (not offered until fixed; reason required), blocked (management decision; reason required) or archived. The panel `status` "
      "becomes active only for active. Each record gets a revision. active/blocked/archived need full access.",
      {"kind": KIND, "ids": p(ARR, "Record ids or slugs"), "status": p(S, "active|draft|inactive|needs_edit|blocked|archived"),
       "reason": p(S, "Why (shown to the team)")}, ["kind", "ids", "status"], write=True, module="catalog3")
def _cstatus(api, a):
    return api.post(f"/api/v3/catalog/{a['kind']}/status", _q(a, "ids", "status", "reason"))


@tool("product_set_status", "Set the availability status of clean-bank products (same statuses as catalog_set_status). Only active products "
      "enter product catalog releases; others are listed as skipped with the reason.",
      {"ids": p(ARR, "Product ids"), "status": p(S, "active|draft|inactive|needs_edit|blocked|archived"), "reason": p(S, "Why")},
      ["ids", "status"], write=True)
def _pstatus(api, a):
    return api.post("/api/wb/products/status", a)


@tool("catalog_compat", "Compatibility of one record: rule, readable text, vehicle count, sample, warnings and (packages) the count of each "
      "required component.", {"kind": KIND, "id": p(S, "Record id or slug")}, ["kind", "id"], module="catalog3")
def _cc(api, a):
    return api.get(f"/api/v3/catalog/{a['kind']}/{a['id']}/compat")


@tool("catalog_price", "Price of one record for a vehicle unit and province: each price item (base, approved, labor, …) resolved through the "
      "vehicle's classification (e.g. carwash type) and the provincial table (empty provincial cells inherit the national value).",
      {"kind": KIND, "id": p(S, "Record id or slug"), "unit": p(S, "Vehicle unit key"), "province": p(S, "Province slug")}, ["kind", "id"],
      module="catalog3")
def _cpr(api, a):
    return api.get(f"/api/v3/catalog/{a['kind']}/{a['id']}/price", **_q(a, "unit", "province"))


@tool("catalog_province_price", "Provincial price table for one price item: mode copy (from national), percent (± % of national), cells "
      "(rows [{slug or value, rate}] or values {...}) or clear (back to national). Exported as prices_by_province.",
      {"kind": KIND, "id": p(S, "Record id or slug"), "item_id": p(S, "Price item id, e.g. p3"), "province": p(S, "Province slug"),
       "mode": p(S, "copy|percent|cells|clear"), "percent": p({"type": "number"}, "Percent change"), "rows": p(ARR, "Cells"),
       "values": p(O, "Values")}, ["kind", "id", "item_id", "province", "mode"], write=True, module="catalog3")
def _cpp(api, a):
    return api.post(f"/api/v3/catalog/{a['kind']}/{a['id']}/province-price", {k: v for k, v in a.items() if k not in ("kind", "id")})


@tool("catalog_raw_add", "Add raw source items (scrape, file, AI, MCP): each becomes an immutable raw row and a new «raw» record (or links to "
      "the record with the same slug). Raw data never changes the catalog.",
      {"kind": KIND, "source": p(S, "scrape|file|ai|mcp"), "source_ref": p(S, "Source name or URL"), "items": p(ARR, "[{title, slug?, url?, ...}]")},
      ["kind", "items"], write=True, module="catalog3")
def _cra(api, a):
    return api.post(f"/api/v3/catalog/{a['kind']}/raw", _q(a, "source", "source_ref", "items"))


@tool("catalog_release", "Build an immutable release of all ready/in-catalog records (panel JSON + CSV + Excel + ZIP, with a diff against the "
      "previous release). preview=true only shows what would be added, changed or removed. Without title/preview lists releases.",
      {"kind": KIND, "title": p(S, "Release title"), "note": p(S, "Note"), "preview": p(B, "Only preview"), "list": p(B, "List releases")},
      ["kind"], write=True, module="catalog3")
def _crel(api, a):
    if a.get("list"):
        return api.get(f"/api/v3/catalog/{a['kind']}/releases")
    return api.post(f"/api/v3/catalog/{a['kind']}/releases", _q(a, "title", "note", "preview"))


@tool("scrape_policy", "Anti-blocking scrape policy: per-domain pacing, concurrency, exponential backoff after 429/503/captcha (Retry-After), "
      "circuit breaker, realistic rotating User-Agent, proxies, optional robots.txt and response size cap. Without arguments shows settings and "
      "per-domain status; pass settings keys to change them; reset=<host> (or \"\" for all) clears a domain's state.",
      {"settings": p(O, "Keys: scrape_min_interval_ms, scrape_max_per_domain, scrape_backoff_max_s, scrape_circuit_after, scrape_circuit_minutes, "
                       "scrape_rotate_ua, respect_robots, scrape_max_mb, scrape_proxies, delay_min_ms, delay_max_ms"),
       "reset": p(S, "Host to reset, or empty for all")}, write=True, module="scraper")
def _scrape_policy(api, a):
    body = dict(a.get("settings") or {})
    if "reset" in a:
        body["reset"] = a["reset"]
    return api.post("/api/v3/scrape-policy", body) if body else api.get("/api/v3/scrape-policy")


# ---------------------------------------------------------------------------
# کاربران و نقش‌ها (۳.۳) — فقط با «دسترسی کامل» به «کاربران و نقش‌ها»
# ---------------------------------------------------------------------------

@tool("role_list", "Roles with their access level per studio section (none | view | edit | full), plus the list of sections.", {}, module="ui3")
def _role_list(api, a):
    return api.get("/api/v3/auth/roles")


@tool("role_save", "Create or edit a role: title (n), description (d), color and levels lv={section: none|view|edit|full}. Without id "
      "creates a new role. The admin role is locked. Changes apply immediately to every user of the role, their API keys and agents.",
      {"id": p(S, "Role id (omit to create)"), "n": p(S, "Title"), "d": p(S, "Description"), "color": p(S, "#RRGGBB"),
       "lv": p(O, "Levels per section, e.g. {\"services\":\"edit\",\"vehicles\":\"view\"}")}, write=True, module="ui3")
def _role_save(api, a):
    return api.post("/api/v3/auth/roles", {k: v for k, v in a.items() if v is not None})


@tool("user_list", "Studio users (name, username, role, active, has_password).", {}, module="ui3")
def _user_list(api, a):
    return api.get("/api/v3/auth/users")


@tool("user_save", "Create or edit a user: name, un (English username), role (role id), on (active), pw (initial password; the user is "
      "asked to change it). Deactivating a user closes their sessions.",
      {"id": p(S, "User id (omit to create)"), "name": p(S, "Full name"), "un": p(S, "Username"), "role": p(S, "Role id"),
       "on": p(B, "Active"), "pw": p(S, "Password")}, write=True, module="ui3")
def _user_save(api, a):
    return api.post("/api/v3/auth/users", {k: v for k, v in a.items() if v is not None})


# ---------------------------------------------------------------------------
# جریان کار، ورود فایل و استخراج (۳.۴)
# ---------------------------------------------------------------------------

@tool("workflow_list", "Workflows (automation graphs) with their nodes, trigger, on/off state and last run. Node types run on real data: "
      "extract (scrape a category into a raw dataset), bank (build clean bank), ai_fill, rembg, gen_image, compat_sug, evaluate, cond, stage, "
      "setfield, human (review task), catalog (product catalog release), add_release (services/packages release), notify, hook_out, wait.",
      {}, module="workflows")
def _wf_list(api, a):
    return api.get("/api/v3/workflows")


@tool("workflow_save", "Create or edit a workflow definition: {id?, n, kind: product|service|package|vehicle, on, desc, nodes:[{id,type,cfg}], "
      "edges:[[from,to,port?]]} (port yes/no after a cond). Turning on enables its automatic trigger (cron, import, edit, stage, webhook).",
      {"id": p(S, "Workflow id (omit to create)"), "n": p(S, "Name"), "kind": p(S, "product|service|package|vehicle"), "on": p(B, "Enabled"),
       "desc": p(S, "Description"), "nodes": p(ARR, "Nodes"), "edges": p(ARR, "Edges")}, write=True, module="workflows")
def _wf_save(api, a):
    return api.post("/api/v3/workflows", {k: v for k, v in a.items() if v is not None})


@tool("workflow_run", "Run a workflow now on real data. Params: record_ids or stage/limit (services/packages); url + source_id + limit, or "
      "dataset_id / bank_id (products). Returns the run; follow it with workflow_runs(id).",
      {"id": p(S, "Workflow id"), "record_ids": p(ARR, "Record ids"), "stage": p(S, "Stage filter"), "limit": p(I, "Max records/items"),
       "url": p(S, "Category URL to scrape (products)"), "source_id": p(I, "Source id"), "dataset_id": p(I, "Existing raw dataset"),
       "bank_id": p(I, "Existing clean bank")}, ["id"], write=True, module="workflows")
def _wf_run(api, a):
    return api.post(f"/api/v3/workflows/{a['id']}/run", {k: v for k, v in a.items() if k != "id" and v is not None})


@tool("workflow_runs", "Workflow runs: with id the full run (status, stats, log, review tasks); otherwise recent runs (wf filter, active=true).",
      {"id": p(I, "Run id"), "wf": p(S, "Workflow id"), "active": p(B, "Only running/waiting"), "cancel": p(B, "Cancel this run")}, module="workflows")
def _wf_runs(api, a):
    if a.get("id") and a.get("cancel"):
        return api.post(f"/api/v3/workflows/runs/{a['id']}/cancel", {})
    if a.get("id"):
        return api.get(f"/api/v3/workflows/runs/{a['id']}")
    return api.get("/api/v3/workflows/runs", wf=a.get("wf"), active="1" if a.get("active") else None)


@tool("workflow_tasks", "Open human-review tasks created by workflows (one per record waiting at a «human» node).", {}, module="workflows")
def _wf_tasks(api, a):
    return api.get("/api/v3/workflows/tasks")


@tool("workflow_task_decide", "Decide a review task: approve continues that record's path from the next node; reject stops it. Ask the user "
      "before deciding on their behalf.", {"id": p(I, "Task id"), "decision": p(S, "approve | reject"), "note": p(S, "Note")},
      ["id", "decision"], write=True, module="workflows")
def _wf_decide(api, a):
    return api.post(f"/api/v3/workflows/tasks/{a['id']}", {"decision": a["decision"], "note": a.get("note") or ""})


@tool("io_import", "Import a file (Excel/CSV/JSON as a data: URL) into a studio section: services, packages, products (raw dataset), vehicles, "
      "taxonomy, relations, reltypes, vsets, workflows, frameworks, schemas, roles, dims, prices. dry_run=true only analyzes (new, existing, "
      "errors, unknown columns).", {"key": p(S, "Section key"), "data_url": p(S, "data:…;base64,…"), "name": p(S, "File name with extension"),
                                    "dry_run": p(B, "Analyze only")}, ["key", "data_url", "name"], write=True, module="ui3")
def _io_import(api, a):
    return api.post("/api/v3/io/import", a)


@tool("datapack_status", "The real-data pack bundled with the studio (panel files: categories, brands, services, packages, engine-oil "
      "products): what it contains versus the current data, and when it was last applied.", {}, [], module="datapack")
def _datapack_status(api, a):
    return api.get("/api/v3/datapack")


@tool("datapack_apply", "REPLACE the current categories, brands, services, packages and products with the bundled real-data pack "
      "(a full backup is made first; vehicles, users, settings and schemas are kept). parts: any of products, refs, taxonomy, catalog3, ui "
      "(default all). Ask the user before calling this.", {"parts": {"type": "array", "items": {"type": "string"}, "description": "Parts to replace"}},
      [], write=True, destructive=True, module="datapack")
def _datapack_apply(api, a):
    return api.post("/api/v3/datapack/apply", a)


@tool("system_upgrade_status", "Version and upgrade state: app version vs data version, upgrade history (from→to, backup, migrations applied), "
      "pending migrations per module, background-removal models (installed / in the shared cache) and whether Python packages are current. "
      "Updating is done on the machine with update.bat / update.sh / deploy/scripts/upgrade-server.sh, not through MCP.", {}, [])
def _system_upgrade_status(api, a):
    return api.get("/api/v3/system/upgrade")


@tool("scrape_start", "Start scraping a store category page into a new raw dataset (uses the anti-blocking scrape policy). Follow progress "
      "with get_dataset or scrape_overview.", {"url": p(S, "Category page URL"), "source_id": p(I, "Source id (auto-detected from URL)"),
                                                "limit": p(I, "Max products")}, ["url"], write=True, module="ui3")
def _scrape_start(api, a):
    return api.post("/api/v3/scrape/start", a)


@tool("scrape_overview", "Raw datasets, clean banks, product catalogs and sources at a glance.", {}, module="ui3")
def _scrape_overview(api, a):
    return api.get("/api/v3/scrape/overview")

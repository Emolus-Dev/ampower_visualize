# Copyright (c) 2026, Ambibuzz Technologies LLP and contributors
# For license information, please see license.txt

"""
Generic document-flow graph for any transactional doctype.

Neighbours of a document are discovered in both directions using Frappe metadata:

* outgoing — Link / Dynamic Link fields of the document and its child tables
  (e.g. Quotation.opportunity, Sales Order Item.prevdoc_docname);
* incoming — every transactional doctype whose Link / Dynamic Link fields (in
  the parent or in any child table) point to it. This mirrors
  ``frappe.desk.form.linked_with.get_linked_doctypes`` but keeps parent-level
  and child-table links side by side (that utility keeps only one of them per
  doctype, e.g. it drops Quotation.opportunity in favour of Quotation Item).

Only *transactional* doctypes become nodes (submittable doctypes plus a small
allow-list such as Lead / Opportunity), so masters like Customer or Item never
flood the graph.

Direction is derived from the creation timestamp (older → newer). Shared hub
doctypes (Project, Task …) are shown but not traversed through. From the
root the graph walks only towards older documents (ancestors) and only towards
newer documents (descendants), which yields the full chain
Opportunity → Quotation → Sales Order → Delivery Note → Sales Invoice …
without pulling in siblings of the ancestors.
"""

from collections import deque
from urllib.parse import quote

import frappe
from frappe.model import table_fields

# Non-submittable doctypes that still behave like transactions in a document flow
INCLUDE_DOCTYPES = {
    "Lead",
    "Opportunity",
    "Prospect",
    "Project",
    "Task",
    "Issue",
    "Warranty Claim",
    "Appointment",
    "Contract",
    "Equipo",
    # cargo_agent
    "Bill of Lading",
    "Bill of Lading Destination",
    "Bill of Lading Protection Surcharge",
    "BL Prefix",
    "Cargo Agent Charge Estimate",
    "Cargo Agent Currency Xchange",
    "Cargo Agent Equipment Assignation",
    "Cargo Agent Movement Code",
    "Cargo Agent Service",
    "Cargo Agent Shipping Instructions",
    "Carrier Container Size",
    "Carrier Package",
    "Carrier Settings",
    "Carrier Trip",
    "Commodity",
    "Container Group",
    "Container Movement Type",
    "Container Size Type",
    "Container Type Group",
    "CUSCAR Log",
    "Customs",
    "Port",
    "Transport Type",
    "Vessel Route Name",
    "Vessel Type",
    # autofrio
    "Autorizacion de cotizacion",
    # pay_gate
    "NeoPayment Request",
    "PayGate Checkout Session",
    "ePayServer Transactions",
    # emolus_chat
    "Social Media Orders",
    "Emolus Chat Room",
    # df_felapp
    "Carta de Cupo",
    "Documentos Contingencia",
    "SAT Documentos Anulados",
    "IGSS Salary Slip",
}

# Submittable doctypes that are ledgers / masters / technical records — too noisy as nodes
EXCLUDE_DOCTYPES = {
    "GL Entry",
    "Stock Ledger Entry",
    "Payment Ledger Entry",
    "Serial and Batch Bundle",
    "Repost Item Valuation",
    "Repost Payment Ledger",
    "Repost Accounting Ledger",
    "Stock Reservation Entry",
    "BOM",
    "Unreconcile Payment",
    "Process Deferred Accounting",
    "Bank Transaction",
    "Process Payment Reconciliation",
}

# Shared "hub" documents: shown as nodes but never traversed through (unless they are the
# root), otherwise every document of the same project / task would flood the graph.
TERMINAL_DOCTYPES = {
    "Project",
    "Task",
    "Issue",
    "Contract",
    "Appointment",
    "Warranty Claim",
}

# Fields that never describe a document flow
IGNORED_FIELDS = {"amended_from"}

MAX_NODES = 200
PER_LINK_LIMIT = 50


def _hook_set(name):
    return {dt for dt in frappe.get_hooks(name) or [] if isinstance(dt, str)}


def get_transaction_config():
    """Allow / deny lists, extensible from any app via the hooks below."""
    return {
        "include": sorted(
            INCLUDE_DOCTYPES | _hook_set("traceability_include_doctypes")
        ),
        "exclude": sorted(
            EXCLUDE_DOCTYPES | _hook_set("traceability_exclude_doctypes")
        ),
        "terminal": sorted(
            TERMINAL_DOCTYPES | _hook_set("traceability_terminal_doctypes")
        ),
    }


def extend_bootinfo(bootinfo):
    """Expose the transaction lists to the desk so the form button uses the same rule."""
    bootinfo.ampower_visualize = get_transaction_config()


def is_transaction_doctype(doctype):
    """True when documents of this doctype should appear as graph nodes."""
    cache = getattr(frappe.local, "dt_trace_is_txn", None)
    if cache is None:
        cache = frappe.local.dt_trace_is_txn = {}
    if doctype in cache:
        return cache[doctype]

    result = False
    if doctype and frappe.db.exists("DocType", doctype):
        cfg = get_transaction_config()
        meta = frappe.get_meta(doctype)
        result = bool(
            not meta.istable
            and not meta.issingle
            and not meta.is_virtual
            and doctype not in cfg["exclude"]
            and (meta.is_submittable or doctype in cfg["include"])
        )
    cache[doctype] = result
    return result


def _local_cache(name):
    cache = getattr(frappe.local, name, None)
    if cache is None:
        cache = {}
        setattr(frappe.local, name, cache)
    return cache


def _field_rows(filters, fields):
    """DocField + Custom Field rows matching filters (Custom Field uses `dt` for the parent)."""
    rows = frappe.get_all(
        "DocField",
        filters=filters,
        fields=[f.replace("dt as parent", "parent") for f in fields],
    )
    rows += frappe.get_all("Custom Field", filters=filters, fields=fields)
    return rows


def _table_containers(child_doctype):
    """Doctypes that hold child_doctype as a Table field."""
    cache = _local_cache("dt_trace_containers")
    if child_doctype not in cache:
        rows = _field_rows(
            [["fieldtype", "in", list(table_fields)], ["options", "=", child_doctype]],
            ["dt as parent"],
        )
        cache[child_doctype] = sorted({r.parent for r in rows})
    return cache[child_doctype]


def _resolve_container(parent):
    """[(linked_doctype, table_doctype)] for a field owner: itself, or its containers if it is a child table."""
    if not frappe.db.exists("DocType", parent):
        return []
    if frappe.get_meta(parent).istable:
        return [
            (c, parent) for c in _table_containers(parent) if is_transaction_doctype(c)
        ]
    return [(parent, parent)] if is_transaction_doctype(parent) else []


def _dynamic_link_specs():
    """All Dynamic Link fields living in transactional doctypes / their child tables."""
    cache = _local_cache("dt_trace_dynamic")
    if "specs" not in cache:
        specs = []
        for r in _field_rows(
            [["fieldtype", "=", "Dynamic Link"]],
            ["dt as parent", "fieldname", "options"],
        ):
            if r.fieldname in IGNORED_FIELDS or not r.options:
                continue
            for linked_dt, table in _resolve_container(r.parent):
                specs.append((linked_dt, table, [r.fieldname], r.options))
        cache["specs"] = specs
    return cache["specs"]


def incoming_link_specs(doctype):
    """
    [(linked_doctype, table_doctype, [fieldnames], doctype_fieldname | None)] describing
    every way a transactional document can reference `doctype`.
    """
    cache = _local_cache("dt_trace_incoming")
    if doctype in cache:
        return cache[doctype]

    by_owner = {}
    for r in _field_rows(
        [["fieldtype", "=", "Link"], ["options", "=", doctype]],
        ["dt as parent", "fieldname"],
    ):
        if r.fieldname not in IGNORED_FIELDS:
            by_owner.setdefault(r.parent, set()).add(r.fieldname)

    specs = []
    for owner, fieldnames in by_owner.items():
        for linked_dt, table in _resolve_container(owner):
            specs.append((linked_dt, table, sorted(fieldnames), None))
    specs += _dynamic_link_specs()
    cache[doctype] = specs
    return specs


def doc_url(doctype, name):
    return f"/app/{frappe.scrub(doctype).replace('_', '-')}/{quote(str(name), safe='')}"


class DocumentGraph:
    def __init__(self, doctype, name):
        self.root = (doctype, name)
        self.info = {}  # key -> row with name / creation / status / title
        self.roles = {}  # key -> "root" | "ancestor" | "descendant"
        self.edges = set()  # (from_key, to_key), always older → newer
        self.truncated = False
        self._nb_cache = {}

    # ── public ────────────────────────────────────────────────────────────

    def build(self):
        self._load_info(self.root[0], [self.root[1]], include_cancelled=True)
        if self.root not in self.info:
            frappe.throw(
                frappe._("{0} {1} does not exist.").format(
                    frappe._(self.root[0]), self.root[1]
                )
            )
        self.roles[self.root] = "root"
        self._walk(-1)
        self._walk(+1)
        return self.as_dict()

    def as_dict(self):
        nodes = []
        for key, role in self.roles.items():
            dt, name = key
            row = self.info[key]
            nodes.append(
                {
                    "id": self._nid(key),
                    "type": "doc",
                    "role": "root" if role == "root" else "group",
                    "direction": role,
                    "doctype": dt,
                    "name": name,
                    "title": row.get("title") or "",
                    "status": row.get("status") or "",
                    "creation": str(row.get("creation") or ""),
                    "url": doc_url(dt, name),
                }
            )
        edges = [
            {
                "from": self._nid(a),
                "to": self._nid(b),
                "label": "",
                "dashed": self._is_shortcut(a, b),
            }
            for a, b in sorted(
                self.edges,
                key=lambda e: (
                    str(self.info[e[0]].creation),
                    str(self.info[e[1]].creation),
                ),
            )
        ]
        return {"nodes": nodes, "edges": edges, "truncated": self.truncated}

    # ── traversal ─────────────────────────────────────────────────────────

    def _walk(self, direction):
        """BFS from the root towards older (direction=-1) or newer (+1) documents."""
        queue = deque([self.root])
        seen = {self.root}
        terminal = set(get_transaction_config()["terminal"])
        while queue:
            cur = queue.popleft()
            cur_order = self._order(cur)
            for nb in self._neighbours(cur):
                if nb not in self.info:
                    continue
                older = self._order(nb) < cur_order
                if (direction < 0) != older:
                    continue
                if nb not in self.roles:
                    if len(self.roles) >= MAX_NODES:
                        self.truncated = True
                        continue
                    self.roles[nb] = "ancestor" if direction < 0 else "descendant"
                self.edges.add((nb, cur) if direction < 0 else (cur, nb))
                if nb not in seen:
                    seen.add(nb)
                    if nb[0] not in terminal:
                        queue.append(nb)

    def _order(self, key):
        return (str(self.info[key].get("creation") or ""), key)

    def _is_shortcut(self, a, b):
        """An edge is a shortcut when b is also reachable from a through another document."""
        adj = {}
        for x, y in self.edges:
            if (x, y) != (a, b):
                adj.setdefault(x, []).append(y)
        stack, seen = [a], {a}
        while stack:
            for y in adj.get(stack.pop(), []):
                if y == b:
                    return True
                if y not in seen:
                    seen.add(y)
                    stack.append(y)
        return False

    # ── neighbour discovery ───────────────────────────────────────────────

    def _neighbours(self, key):
        if key in self._nb_cache:
            return self._nb_cache[key]
        found = set()
        dt, name = key
        found |= self._outgoing(dt, name)
        found |= self._incoming(dt, name)
        found.discard(key)

        by_dt = {}
        for ndt, nname in found:
            if (ndt, nname) not in self.info:
                by_dt.setdefault(ndt, []).append(nname)
        for ndt, names in by_dt.items():
            self._load_info(ndt, names)

        self._nb_cache[key] = found
        return found

    def _outgoing(self, doctype, name):
        """Documents referenced by Link / Dynamic Link fields of the doc and its child rows."""
        out = set()
        try:
            doc = frappe.get_doc(doctype, name)
        except frappe.DoesNotExistError:
            return out

        def collect(row, meta):
            for df in meta.get_link_fields():
                val = row.get(df.fieldname)
                if (
                    val
                    and df.fieldname not in IGNORED_FIELDS
                    and is_transaction_doctype(df.options)
                ):
                    out.add((df.options, val))
            for df in meta.get_dynamic_link_fields():
                val, ref_dt = row.get(df.fieldname), row.get(df.options)
                if val and ref_dt and is_transaction_doctype(ref_dt):
                    out.add((ref_dt, val))

        collect(doc, doc.meta)
        for tf in doc.meta.get_table_fields():
            child_meta = frappe.get_meta(tf.options)
            for row in doc.get(tf.fieldname) or []:
                collect(row, child_meta)
        return out

    def _incoming(self, doctype, name):
        """Documents that link to this one (parent fields or child-table fields)."""
        out = set()
        for linked_dt, table, fieldnames, doctype_fieldname in incoming_link_specs(
            doctype
        ):
            if not frappe.has_permission(linked_dt):
                continue
            filters = [[linked_dt, "docstatus", "!=", 2]]
            or_filters = [[table, f, "=", name] for f in fieldnames]
            if doctype_fieldname:
                filters.append([table, doctype_fieldname, "=", doctype])
            try:
                names = frappe.get_list(
                    linked_dt,
                    filters=filters,
                    or_filters=or_filters,
                    pluck="name",
                    distinct=True,
                    limit=PER_LINK_LIMIT,
                    order_by=None,
                )
            except Exception:
                frappe.log_error(
                    frappe.get_traceback(),
                    f"Document Traceability: links {linked_dt} → {doctype}",
                )
                continue
            out.update((linked_dt, n) for n in names)
        return out

    # ── node data ─────────────────────────────────────────────────────────

    def _load_info(self, doctype, names, include_cancelled=False):
        """Fetch creation / status / title for readable, non-cancelled documents (permission aware)."""
        if not names or not frappe.has_permission(doctype):
            return
        meta = frappe.get_meta(doctype)
        fields = ["name", "creation", "docstatus"]
        if meta.has_field("status"):
            fields.append("status")
        title_field = meta.get_title_field()
        if title_field != "name" and meta.has_field(title_field):
            fields.append(f"{title_field} as title")
        filters = {"name": ["in", list(set(names))]}
        if not include_cancelled:
            filters["docstatus"] = ["!=", 2]
        try:
            rows = frappe.get_list(
                doctype, filters=filters, fields=fields, order_by=None, limit=len(names)
            )
        except frappe.PermissionError:
            return
        for row in rows:
            if not row.get("status") and meta.is_submittable:
                row.status = {0: "Draft", 1: "Submitted", 2: "Cancelled"}.get(
                    row.docstatus, ""
                )
            self.info[(doctype, row.name)] = row

    @staticmethod
    def _nid(key):
        return f"{key[0]}||{key[1]}"

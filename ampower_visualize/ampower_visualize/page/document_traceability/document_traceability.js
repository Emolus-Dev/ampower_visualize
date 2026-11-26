// Copyright (c) 2026, Ambibuzz Technologies LLP and contributors
// For license information, please see license.txt

// Doctype display config

/** Translation context — keeps this page's wording independent from the global desk translations. */
const DT_CTX = "Document Traceability";
const _t = (txt, replace) => __(txt, replace, DT_CTX);

/**
 * Known doctypes. `item_abbrev` marks the doctypes that also support the item-level view.
 * Any other transactional doctype gets a generated abbreviation and colour.
 */
const DOCTYPE_CFG = {
	"Lead":                  { abbrev: "LD",  color: "gray" },
	"Opportunity":           { abbrev: "OPP", color: "yellow", child: "Opportunity Item" },
	"Quotation":             { abbrev: "QTN", color: "purple", child: "Quotation Item" },
	"Sales Order":      { abbrev: "SO", item_abbrev: "SOI", child: "Sales Order Item",      color: "blue" },
	"Delivery Note":    { abbrev: "DN", item_abbrev: "DNI", child: "Delivery Note Item",    color: "green" },
	"Sales Invoice":    { abbrev: "SI", item_abbrev: "SII", child: "Sales Invoice Item",    color: "orange" },
	"Pick List":             { abbrev: "PL",  color: "cyan",   child: "Pick List Item" },
	"Material Request": { abbrev: "MR", item_abbrev: "MRI", child: "Material Request Item", color: "yellow" },
	"Request for Quotation": { abbrev: "RFQ", color: "yellow", child: "Request for Quotation Item" },
	"Supplier Quotation":    { abbrev: "SQ",  color: "purple", child: "Supplier Quotation Item" },
	"Purchase Order":   { abbrev: "PO", item_abbrev: "POI", child: "Purchase Order Item",   color: "purple" },
	"Purchase Receipt": { abbrev: "PR", item_abbrev: "PRI", child: "Purchase Receipt Item", color: "cyan" },
	"Purchase Invoice": { abbrev: "PI", item_abbrev: "PII", child: "Purchase Invoice Item", color: "pink" },
	"Production Plan":  { abbrev: "PP", item_abbrev: "PPI", child: "Production Plan Item",  color: "gray" },
	"Work Order":       { abbrev: "WO", item_abbrev: "WOI", child: "Work Order Item",       color: "red" },
	"Job Card":         { abbrev: "JC", item_abbrev: "JCI", child: "Job Card Item",         color: "pink" },
	"Stock Entry":      { abbrev: "SE", item_abbrev: "SEI", child: "Stock Entry Detail",    color: "cyan" },
	"Payment Request":       { abbrev: "PRQ", color: "orange" },
	"Payment Entry":         { abbrev: "PE",  color: "green" },
	"Journal Entry":         { abbrev: "JE",  color: "gray" },
	"Project":               { abbrev: "PRJ", color: "blue" },
	"Task":                  { abbrev: "TSK", color: "gray" },
};

/** Return the Frappe colour token (blue, green, …) for a doctype; unknown doctypes get a stable hashed colour. */
function dt_color(doctype) {
	const cfg = DOCTYPE_CFG[doctype];
	if (cfg) return cfg.color;
	let h = 0;
	for (const ch of doctype || "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
	return DT_COLORS[h % DT_COLORS.length];
}

/** CSS custom properties consumed by .dt-node / .dt-badge / .dt-swatch (theme aware). */
function dt_color_vars(doctype) {
	const c = dt_color(doctype);
	return `--dt-bg:var(--bg-${c});--dt-fg:var(--text-on-${c})`;
}

/** Translated doctype label (page context first, then the global desk translation). */
function dt_label(doctype) {
	return _t(doctype || "");
}

/** Return the translated abbreviation for a doctype (generated from its initials when unknown). */
function dt_abbrev(doctype) {
	const cfg = DOCTYPE_CFG[doctype];
	if (cfg) return _t(cfg.abbrev);
	const words = (doctype || "").split(/\s+/).filter(Boolean);
	return (words.length > 1 ? words.map(w => w[0]).join("") : words.join("")).substring(0, 3).toUpperCase();
}

/** Return the translated abbreviation for an item row (child table) of a doctype. */
function dt_item_abbrev(doctype, fallback) {
	const cfg = DOCTYPE_CFG[doctype];
	return cfg && cfg.item_abbrev ? _t(cfg.item_abbrev) : (fallback || "ITEM");
}

/** Child table (items) doctype name for a parent doctype. */
function dt_child(doctype) {
	return (DOCTYPE_CFG[doctype] || {}).child || `${doctype} Item`;
}

/** True when the item-level (radial) view is available for the doctype. */
function dt_supports_items(doctype) {
	return Boolean((DOCTYPE_CFG[doctype] || {}).item_abbrev);
}

const DT_METHOD = "ampower_visualize.ampower_visualize.page.document_traceability.document_traceability";

// dagre.bundle.js imports @dagrejs/dagre and sets window.dagre; loaded on demand.
let _dt_dagre_loading = null;
function dt_load_dagre() {
	if (window.dagre) return Promise.resolve();
	if (!_dt_dagre_loading) {
		_dt_dagre_loading = frappe.require("dagre.bundle.js").then(() => {
			if (!window.dagre) throw new Error("dagre failed to load");
		});
	}
	return _dt_dagre_loading;
}

/** Frappe colour tokens that have both --bg-* and --text-on-* variants (light + dark). */
const DT_COLORS = ["blue", "green", "orange", "yellow", "purple", "cyan", "pink", "gray", "red"];

/** Stylesheet built on Frappe design tokens so the view follows the desk theme (light / dark). */
const DT_STYLE = `
.dt-canvas {
	position: relative; overflow: hidden; height: calc(100vh - 140px);
	cursor: grab; user-select: none; font-family: var(--font-stack);
	background-color: var(--bg-color);
	background-image: radial-gradient(var(--dark-border-color) 1px, transparent 1px);
	background-size: 16px 16px;
	border: 1px solid var(--border-color); border-radius: var(--border-radius-lg);
}
.dt-canvas svg text { font-family: var(--font-stack); }
.dt-msg { fill: var(--text-muted); font-size: 13px; }
.dt-msg.dt-error { fill: var(--red-500); }
.dt-edge { stroke: var(--dt-fg); stroke-opacity: .5; stroke-width: 1.5; transition: opacity .15s ease; }
.dt-focus .dt-edge { opacity: .15; }
.dt-focus .dt-edge.is-active { opacity: 1; stroke-opacity: 1; stroke-width: 2; }
.dt-qty-label {
	fill: var(--text-muted); font-size: 9px; font-weight: 600;
	stroke: var(--bg-color); stroke-width: 3; paint-order: stroke;
}
.dt-node { cursor: grab; }
.dt-node .dt-sq {
	fill: var(--dt-bg); stroke: var(--dt-fg); stroke-opacity: .3; stroke-width: 1;
	filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .08));
	transition: stroke-opacity .15s ease;
}
.dt-node:hover .dt-sq { stroke-opacity: .9; }
.dt-node .dt-abbr { fill: var(--dt-fg); font-weight: 700; }
.dt-node.dt-item .dt-sq { fill: var(--card-bg); stroke-opacity: .55; }
.dt-node.dt-root .dt-sq { fill: var(--btn-primary); stroke: none; }
.dt-node.dt-root .dt-abbr { fill: var(--neutral); }
.dt-ring { fill: none; stroke: var(--gray-400); stroke-width: 1.5; stroke-dasharray: 4 3; }
.dt-lbl-title { fill: var(--text-color); font-weight: 600; }
.dt-lbl-sub { fill: var(--text-muted); }
.dt-overlay {
	position: absolute; z-index: 5; background: var(--card-bg);
	border: 1px solid var(--border-color); border-radius: var(--border-radius-md);
	box-shadow: var(--shadow-sm);
}
.dt-zoom { bottom: 12px; right: 12px; display: flex; flex-direction: column; gap: 2px; padding: 2px; }
.dt-zoom .btn { background: transparent; box-shadow: none; color: var(--text-muted); }
.dt-zoom .btn:hover { background: var(--btn-default-hover-bg); color: var(--text-color); }
.dt-legend {
	top: 12px; left: 12px; max-width: calc(100% - 24px);
	display: flex; flex-wrap: wrap; gap: 4px 14px; padding: 6px 12px;
	font-size: var(--text-xs); color: var(--text-muted); pointer-events: none;
}
.dt-legend-item { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.dt-legend-item.dt-legend-off { opacity: .4; }
.dt-legend-sep { width: 1px; align-self: stretch; background: var(--border-color); }
.dt-legend-edge { stroke: var(--text-muted); stroke-width: 1.5; }
.dt-legend-edge-head { fill: var(--text-muted); }
.dt-swatch {
	width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0;
	background: var(--dt-bg); border: 1px solid var(--dt-fg);
}
.dt-swatch.dt-root { background: var(--btn-primary); border-color: var(--btn-primary); }
.dt-swatch.dt-item { background: var(--card-bg); border-color: var(--dt-fg, var(--text-muted)); }
.dt-panel {
	top: 12px; right: 12px; width: 300px; padding: 12px; z-index: 10;
	max-height: calc(100% - 24px); overflow-y: auto;
	border-radius: var(--border-radius-lg); box-shadow: var(--shadow-lg);
	font-size: var(--text-sm); color: var(--text-color);
}
.dt-panel-head { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.dt-panel-title { flex: 1; font-weight: 600; color: var(--heading-color); word-break: break-all; }
.dt-badge {
	flex-shrink: 0; font-size: var(--text-xs); font-weight: 600; padding: 2px 8px;
	border-radius: var(--border-radius-sm); background: var(--dt-bg); color: var(--dt-fg);
}
.dt-panel-meta {
	display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; margin-bottom: 12px;
}
.dt-panel-meta dt { color: var(--text-muted); font-weight: 400; }
.dt-panel-meta dd { margin: 0; word-break: break-all; }
.dt-tech-name { color: var(--text-muted); font-size: var(--text-xs); }
.dt-section-title {
	font-size: var(--text-xs); font-weight: 500; color: var(--text-muted);
	margin: 14px 0 6px; padding-top: 12px; border-top: 1px solid var(--border-color);
}
.dt-items-table { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
.dt-items-table th {
	color: var(--text-muted); font-weight: 500; text-align: left;
	padding: 4px 6px; border-bottom: 1px solid var(--border-color);
}
.dt-items-table td { padding: 6px; border-bottom: 1px solid var(--border-color); word-break: break-all; }
.dt-items-table .dt-num { text-align: right; white-space: nowrap; }
.dt-empty { color: var(--text-muted); font-size: var(--text-sm); }
${DT_COLORS.map(c => `.dt-arrow-${c} { fill: var(--text-on-${c}); }`).join("\n")}
`;

// Frappe page lifecycle

frappe.pages["document-traceability"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: _t("Document Traceability"),
		single_column: true,
	});
	frappe.dom.set_style(DT_STYLE, "dt-traceability-style");
	wrapper._dt_view = new DocTraceView(page);
};

frappe.pages["document-traceability"].on_page_show = function (wrapper) {
	const opts = frappe.route_options || {};
	const view = wrapper._dt_view;
	if (!view) return;
	if (opts.doctype && opts.docname) {
		frappe.route_options = {};
		view.set_doc(opts.doctype, opts.docname);
	}
};

frappe.pages["document-traceability"].on_page_leave = function () {
	$(window).off("mousemove.dt mouseup.dt");
};

// Main view class

class DocTraceView {
	constructor(page) {
		this.page    = page;
		this.doctype = null;
		this.docname = null;
		this._build_toolbar();
		this._build_canvas();
	}

	// Toolbar

	_build_toolbar() {
		this.page.add_button(_t("Re-trace"), () => this.run_trace(),
			{ icon: "es-line-reload" });
		this.view_field = this.page.add_field({
			fieldname: "dt_view",
			label: _t("View"),
			fieldtype: "Select",
			options: [
				{ value: "documents", label: _t("Documents") },
				{ value: "items",     label: _t("Items") },
			],
			default: "documents",
			change: () => this.run_trace(),
		});
	}

	/** Current view; falls back to "documents" when the doctype has no item-level view. */
	_current_view() {
		const supports = dt_supports_items(this.doctype);
		const $opt = this.view_field.$input.find('option[value="items"]');
		$opt.prop("disabled", !supports);
		if (!supports && this.view_field.get_value() === "items") {
			this.view_field.$input.val("documents");
		}
		return supports ? (this.view_field.get_value() || "documents") : "documents";
	}

	// Canvas + interaction setup

	_build_canvas() {
		const zoom_btn = (id, icon, title) =>
			`<button id="${id}" class="btn btn-default btn-sm icon-btn" title="${title}">${frappe.utils.icon(icon, "sm")}</button>`;
		this.$wrap = $(`
			<div class="dt-canvas">
				<svg id="dt-svg" style="position:absolute;top:0;left:0;
					width:100%;height:100%;overflow:visible"></svg>
				<div id="dt-panel" class="dt-overlay dt-panel" style="display:none"></div>
				<div id="dt-zoom-ctrl" class="dt-overlay dt-zoom">
					${zoom_btn("dt-zoom-in", "es-line-add", _t("Zoom in"))}
					${zoom_btn("dt-zoom-fit", "es-line-expand", _t("Fit graph"))}
					${zoom_btn("dt-zoom-out", "es-line-dash", _t("Zoom out"))}
				</div>
			</div>
		`).appendTo($(this.page.body));

		this.$svg   = this.$wrap.find("#dt-svg");
		this.$panel = this.$wrap.find("#dt-panel");

		// Zoom button helpers — zoom centred on canvas midpoint
		const _zoom_btn = (factor) => {
			const cw = this.$wrap[0].offsetWidth;
			const ch = this.$wrap[0].offsetHeight;
			const cx = cw / 2, cy = ch / 2;
			this._vp.x = cx - factor * (cx - this._vp.x);
			this._vp.y = cy - factor * (cy - this._vp.y);
			this._vp.scale *= factor;
			this._apply_vp();
		};
		this.$wrap.find("#dt-zoom-in" ).on("click", (e) => { e.stopPropagation(); _zoom_btn(1.25); });
		this.$wrap.find("#dt-zoom-out").on("click", (e) => { e.stopPropagation(); _zoom_btn(1 / 1.25); });
		this.$wrap.find("#dt-zoom-fit").on("click", (e) => {
			e.stopPropagation();
			if (this._fit_vp) { this._vp = { ...this._fit_vp }; this._apply_vp(); }
		});

		/**
		 * Viewport state — the SVG root group is transformed as:
		 *   translate(vp.x, vp.y) scale(vp.scale)
		 * so a node at SVG (nx, ny) appears at screen (vp.x + nx*scale, vp.y + ny*scale).
		 */
		this._vp        = { x: 0, y: 0, scale: 1 };
		this._drag      = null;
		this._node_drag = null;

		// Zoom centred on cursor position
		this.$wrap.on("wheel", (e) => {
			e.preventDefault();
			const delta = e.originalEvent.deltaY < 0 ? 1.1 : 0.9;
			const rect  = this.$wrap[0].getBoundingClientRect();
			const mx    = e.originalEvent.clientX - rect.left;
			const my    = e.originalEvent.clientY - rect.top;
			this._vp.x  = mx - delta * (mx - this._vp.x);
			this._vp.y  = my - delta * (my - this._vp.y);
			this._vp.scale *= delta;
			this._apply_vp();
		}).on("mousedown", (e) => {
			// Start canvas pan only when the click lands on the background, not a node
			if ($(e.target).closest("[data-nid]").length) return;
			this.$wrap.css("cursor", "grabbing");
			this._drag = { sx: e.clientX - this._vp.x, sy: e.clientY - this._vp.y };
		});

		$(window).on("mousemove.dt", (e) => {
			if (this._node_drag) {
				// Node drag — move node group + label group + update connected edge endpoints
				const nd    = this._node_drag;
				const scale = this._vp.scale || 1;
				const dx    = (e.clientX - nd.ox) / scale;
				const dy    = (e.clientY - nd.oy) / scale;
				if (Math.abs(dx) > 3 || Math.abs(dy) > 3) nd.moved = true;
				const nx = nd.sx + dx;
				const ny = nd.sy + dy;
				const dom = this._node_dom.get(nd.node.id);
				dom.nx = nx;
				dom.ny = ny;
				nd.g_el.setAttribute("transform", `translate(${nx},${ny})`);
				nd.lbl_g.setAttribute("transform", `translate(${nx},${ny})`);
				(this._node_edges.get(nd.node.id) || []).forEach(ed => this._layout_edge(ed));
			} else if (this._drag) {
				// Canvas pan
				this._vp.x = e.clientX - this._drag.sx;
				this._vp.y = e.clientY - this._drag.sy;
				this._apply_vp();
			}
		}).on("mouseup.dt", () => {
			if (this._node_drag) {
				const nd = this._node_drag;
				// A mousedown + mouseup with no significant movement is treated as a click
				if (!nd.moved) this.show_panel(nd.node);
				this._node_drag = null;
			}
			this._drag = null;
			this.$wrap.css("cursor", "grab");
		});
	}

	/** Apply the current viewport state to the SVG root group. */
	_apply_vp() {
		const { x, y, scale } = this._vp;
		this.$svg.find("#dt-root").attr("transform", `translate(${x},${y}) scale(${scale})`);
	}

	/**
	 * Post-render collision resolver.
	 *
	 * Iteratively nudges item nodes outward along the root→node direction
	 * whenever a qty-on-arrow label overlaps any node ID / name label.
	 * Uses getBoundingClientRect() so all viewport transforms are accounted for.
	 *
	 * Reads this._node_dom (nid → { g_el, lbl_g, nx, ny, … }) and
	 * this._node_edges (nid → [edge]) populated by _build_radial_svg().
	 */
	_resolve_overlaps() {
		const node_dom = this._node_dom;
		const svg      = this.$svg[0];
		const qty_els  = [...svg.querySelectorAll(".dt-qty-label")];
		const name_els = [...svg.querySelectorAll(".dt-node-lbl")];
		if (!qty_els.length || !name_els.length) return;

		const PAD      = 5;    // extra breathing room around qty label (px, screen space)
		const STEP     = 22;   // px to nudge the node outward per collision (SVG space)
		const MAX_ITER = 8;

		const hit = (a, b) =>
			a.left   - PAD < b.right  &&
			b.left   - PAD < a.right  &&
			a.top    - PAD < b.bottom &&
			b.top    - PAD < a.bottom;

		for (let iter = 0; iter < MAX_ITER; iter++) {
			let any_moved = false;

			for (const qt of qty_els) {
				const nid = qt._node_to_id;
				const nd  = nid ? node_dom.get(nid) : null;
				if (!nd) continue;

				// Check this qty label against every node ID / name label
				const qr = qt.getBoundingClientRect();
				let clash = false;
				for (const ne of name_els) {
					if (hit(qr, ne.getBoundingClientRect())) { clash = true; break; }
				}
				if (!clash) continue;

				// Nudge the item node outward from the SVG origin (= root at 0,0)
				const rl = Math.hypot(nd.nx, nd.ny) || 1;
				nd.nx += (nd.nx / rl) * STEP;
				nd.ny += (nd.ny / rl) * STEP;
				nd.g_el.setAttribute("transform",  `translate(${nd.nx},${nd.ny})`);
				nd.lbl_g.setAttribute("transform", `translate(${nd.nx},${nd.ny})`);

				// Update all edges connected to the nudged node
				(this._node_edges.get(nid) || []).forEach(ed => this._layout_edge(ed));

				any_moved = true;
			}

			if (!any_moved) break;
		}
	}

	/**
	 * Place a connector between two nodes.
	 *
	 * Each node owns a hit box covering its square AND the text label below it.
	 * The line starts where it leaves the source box and stops (with a small gap)
	 * where it enters the target box, so the arrowhead is never hidden behind
	 * the square or the label. The qty label follows the trimmed segment.
	 *
	 * @param {object} ed  { line, from, to, qty_t }
	 */
	_layout_edge(ed) {
		const a = this._node_dom.get(ed.from), b = this._node_dom.get(ed.to);
		if (!a || !b) return;
		const dx = b.nx - a.nx, dy = b.ny - a.ny;
		const len = Math.hypot(dx, dy) || 1;

		// Slab intersection of the segment a→b with a node box → [t_enter, t_exit]
		const slab = (n) => {
			let t0 = -Infinity, t1 = Infinity;
			for (const [p, d, lo, hi] of [
				[a.nx, dx, n.nx - n.half, n.nx + n.half],
				[a.ny, dy, n.ny - n.half, n.ny + n.bottom],
			]) {
				if (Math.abs(d) < 1e-9) {
					if (p < lo || p > hi) return null;
					continue;
				}
				const u = (lo - p) / d, v = (hi - p) / d;
				t0 = Math.max(t0, Math.min(u, v));
				t1 = Math.min(t1, Math.max(u, v));
			}
			return t0 <= t1 ? [t0, t1] : null;
		};

		const GAP = 4;
		const sa = slab(a), sb = slab(b);
		let ts = (sa ? sa[1] : 0) + GAP / len;
		let te = (sb ? sb[0] : 1) - GAP / len;
		// Overlapping boxes — fall back to the square borders only
		if (te - ts < 16 / len) {
			ts = Math.min(0.5, (a.half + GAP) / len);
			te = Math.max(0.5, 1 - (b.half + GAP) / len);
		}

		const x1 = a.nx + dx * ts, y1 = a.ny + dy * ts;
		const x2 = a.nx + dx * te, y2 = a.ny + dy * te;
		ed.line.setAttribute("x1", x1);
		ed.line.setAttribute("y1", y1);
		ed.line.setAttribute("x2", x2);
		ed.line.setAttribute("y2", y2);

		if (ed.qty_t) {
			// Perpendicular unit vector — flipped so it always points upward (negative SVG y)
			let px = -dy / len, py = dx / len;
			if (py > 0) { px = -px; py = -py; }
			const off = ed.qty_t._loff || 10;
			ed.qty_t.setAttribute("x", (x1 + x2) / 2 + px * off);
			ed.qty_t.setAttribute("y", (y1 + y2) / 2 + py * off);
		}
	}

	// Public API

	/** Switch to a new document and immediately run the trace. */
	set_doc(doctype, docname) {
		this.doctype = doctype;
		this.docname = docname;
		this.page.set_title(`${dt_label(doctype)}: ${docname}`);
		this.run_trace();
	}

	/** Call the Python backend and render the result. */
	run_trace() {
		if (!this.doctype || !this.docname) return;
		const view   = this._current_view();
		const req_id = (this._req_id = (this._req_id || 0) + 1);
		const msg    = (text, cls = "") => this.$svg.html(
			`<text x="50%" y="50%" text-anchor="middle" class="dt-msg ${cls}">${frappe.utils.escape_html(text)}</text>`
		);
		msg(_t("Tracing…"));
		this.$panel.hide();
		this.$wrap.find(".dt-legend").remove();

		frappe.call({
			method: view === "items" ? `${DT_METHOD}.get_document_trace` : `${DT_METHOD}.get_document_graph`,
			args: view === "items"
				? { doctype: this.doctype, docname: this.docname, include_items: 1 }
				: { doctype: this.doctype, docname: this.docname },
			callback: (r) => {
				if (req_id !== this._req_id) return;
				const data = r.message || { nodes: [], edges: [] };
				if (!data.nodes.length || (view === "documents" && data.nodes.length < 2)) {
					msg(_t("No linked documents found."));
					if (view === "documents" && data.nodes.length) this._build_legend(data);
					return;
				}
				if (view === "items") {
					this._render_radial(data);
				} else {
					dt_load_dagre()
						.then(() => req_id === this._req_id && this._render_flow(data))
						.catch(() => msg(_t("Could not load the graph."), "dt-error"));
				}
				if (data.truncated) {
					frappe.show_alert({
						message: _t("The graph was truncated at {0} documents.", [data.nodes.length]),
						indicator: "orange",
					});
				}
			},
			error: () => req_id === this._req_id && msg(_t("Could not load the graph."), "dt-error"),
		});
	}

	// Flow layout (documents view) — ancestors on the left, descendants on the right

	_render_flow(data) {
		const NODE_SZ = { root: 68, group: 52 };
		const g = new window.dagre.graphlib.Graph();
		g.setGraph({ rankdir: "LR", ranksep: 130, nodesep: 36 });
		g.setDefaultEdgeLabel(() => ({}));
		for (const n of data.nodes) {
			const sz = NODE_SZ[n.role] || 52;
			g.setNode(n.id, { width: 150, height: sz + 44 });
		}
		for (const e of data.edges) {
			if (g.hasNode(e.from) && g.hasNode(e.to)) g.setEdge(e.from, e.to);
		}
		window.dagre.layout(g);

		// dagre returns box centres; our node origin is the square centre (label hangs below)
		const positions = new Map();
		for (const n of data.nodes) {
			const p  = g.node(n.id);
			const sz = NODE_SZ[n.role] || 52;
			positions.set(n.id, { x: p.x, y: p.y - p.height / 2 + sz / 2 });
		}
		this._build_radial_svg(data, positions);
	}

	// Radial layout

	_render_radial(data) {
		const positions = this._compute_radial(data);
		this._build_radial_svg(data, positions);
	}

	/**
	 * Compute SVG (x, y) positions for every node.
	 *
	 * Supports two layouts depending on whether the backend emitted group nodes:
	 *
	 * THREE-TIER  (root is the SO/MR/PO itself)
	 *   root → item rows → leaf docs
	 *
	 * FOUR-TIER   (root is a DN/SI/PR that links back to one or more SOs)
	 *   root → SO/MR/PO group → item rows → leaf docs
	 *
	 * In the four-tier layout each group node is placed uniformly around the
	 * root. Its item rows fan 270° around it (away from the root), and each
	 * item's leaves spread 60° outward from the item — decoupling leaf spacing
	 * from the item/group angular allocation so leaves never become too cramped.
	 *
	 * @param {object} data  { nodes, edges } from the Python backend
	 * @returns {Map<string, {x:number, y:number}>}
	 */
	_compute_radial(data) {
		const meta = {};
		for (const n of data.nodes) meta[n.id] = n;

		// Build adjacency maps for all tier transitions
		const root_to_groups = new Map();
		const root_to_items  = new Map();
		const group_to_items = new Map();
		const item_to_leaves = new Map();

		for (const e of data.edges) {
			const f = meta[e.from], t = meta[e.to];
			if (!f || !t) continue;
			if (f.role === "root"  && t.role === "group") {
				if (!root_to_groups.has(e.from)) root_to_groups.set(e.from, []);
				root_to_groups.get(e.from).push(e.to);
			}
			if (f.role === "root"  && t.role === "item") {
				if (!root_to_items.has(e.from)) root_to_items.set(e.from, []);
				root_to_items.get(e.from).push(e.to);
			}
			if (f.role === "group" && t.role === "item") {
				if (!group_to_items.has(e.from)) group_to_items.set(e.from, []);
				group_to_items.get(e.from).push(e.to);
			}
			if (f.role === "item"  && t.role === "leaf") {
				if (!item_to_leaves.has(e.from)) item_to_leaves.set(e.from, []);
				item_to_leaves.get(e.from).push(e.to);
			}
		}

		const positions = new Map();

		// Single centre root — the document the user navigated from
		const main_root =
			data.nodes.find(n => n.role === "root" &&
				n.doctype === this.doctype && n.name === this.docname) ||
			data.nodes.find(n => n.role === "root" &&
				(root_to_groups.has(n.id) || root_to_items.has(n.id))) ||
			data.nodes.find(n => n.role === "root");

		if (!main_root) return positions;
		positions.set(main_root.id, { x: 0, y: 0 });

		const has_groups = root_to_groups.size > 0;

		if (has_groups) {
			/**
			 * FOUR-TIER layout: root → group → item → leaf
			 *
			 * Groups are placed uniformly around the root at GROUP_R.
			 * Items fan 270° around their group node (centred on the outward
			 * direction so the inward 90° stays clear for the root→group edge).
			 * Leaves spread a fixed 60° arc around each item's outward direction,
			 * keeping leaf spacing independent of how many items the group has.
			 */
			const all_groups = [...new Set([...root_to_groups.values()].flat())];
			const n_groups   = all_groups.length || 1;
			const max_items  = Math.max(1, ...all_groups.map(
				gid => (group_to_items.get(gid) || []).length));
			const max_leaves = Math.max(1, ...[...item_to_leaves.values()].map(
				a => a.length));

			// Adaptive radii for 4-tier
			const LEAF_R  = Math.min(220, Math.max(130, 65 * max_leaves));
			const ITEM_R  = Math.min(300, Math.max(170,
				Math.ceil(90 * max_items / (Math.PI * 1.5))));
			const GROUP_R = Math.max(260, ITEM_R + LEAF_R + 100);

			const ITEM_SPREAD = Math.PI * 1.5;
			const LEAF_SPREAD = Math.PI / 3;

			all_groups.forEach((gid, gi) => {
				const theta_g = (2 * Math.PI * gi / n_groups) - Math.PI / 2;
				const gx = GROUP_R * Math.cos(theta_g);
				const gy = GROUP_R * Math.sin(theta_g);
				positions.set(gid, { x: gx, y: gy });

				const items   = group_to_items.get(gid) || [];
				const n_items = items.length;

				items.forEach((iid, ii) => {
					const theta_i = theta_g + (n_items > 1
						? ITEM_SPREAD * (ii / (n_items - 1) - 0.5)
						: 0);
					const ix = gx + ITEM_R * Math.cos(theta_i);
					const iy = gy + ITEM_R * Math.sin(theta_i);
					positions.set(iid, { x: ix, y: iy });

					const leaves = item_to_leaves.get(iid) || [];
					const nl     = leaves.length;
					if (!nl) return;

					leaves.forEach((lid, li) => {
						const theta_l = theta_i + (nl > 1
							? LEAF_SPREAD * (li / (nl - 1) - 0.5)
							: 0);
						positions.set(lid, {
							x: ix + LEAF_R * Math.cos(theta_l),
							y: iy + LEAF_R * Math.sin(theta_l),
						});
					});
				});
			});

		} else {
			/**
			 * THREE-TIER layout: root → item → leaf
			 *
			 * Uses the same fan algorithm as the four-tier layout:
			 * items fan 270° around the root (treating root as the implicit group),
			 * leaves spread a fixed 60° arc around each item's outward direction.
			 * This matches the visual quality of the DN/SI/PR four-tier view.
			 */
			const all_items  = [...new Set([...root_to_items.values()].flat())];
			const n_items    = all_items.length || 1;
			const max_leaves = Math.max(1, ...[...item_to_leaves.values()].map(
				a => a.length));

			const LEAF_R      = Math.min(220, Math.max(130, 65 * max_leaves));
			const ITEM_R      = Math.min(300, Math.max(170,
				Math.ceil(90 * n_items / (Math.PI * 1.5))));
			const ITEM_SPREAD = Math.PI * 1.5;
			const LEAF_SPREAD = Math.PI / 3;

			all_items.forEach((iid, ii) => {
				const theta_i = -Math.PI / 2 + (n_items > 1
					? ITEM_SPREAD * (ii / (n_items - 1) - 0.5)
					: 0);
				const ix = ITEM_R * Math.cos(theta_i);
				const iy = ITEM_R * Math.sin(theta_i);
				positions.set(iid, { x: ix, y: iy });

				const leaves = item_to_leaves.get(iid) || [];
				const nl     = leaves.length;
				if (!nl) return;

				leaves.forEach((lid, li) => {
					const theta_l = theta_i + (nl > 1
						? LEAF_SPREAD * (li / (nl - 1) - 0.5)
						: 0);
					positions.set(lid, {
						x: ix + LEAF_R * Math.cos(theta_l),
						y: iy + LEAF_R * Math.sin(theta_l),
					});
				});
			});
		}

		// Orphan handler — nodes not placed by the layout above (rare)
		// Root-role nodes other than main_root are skipped intentionally.
		let ox = 0;
		for (const nd of data.nodes) {
			if (positions.has(nd.id)) continue;
			if (nd.role === "root") continue;
			positions.set(nd.id, { x: ox, y: 800 });
			ox += 160;
		}

		return positions;
	}

	/**
	 * Build the SVG from computed positions.
	 *
	 * Three rendering layers (appended in order so z-order is correct):
	 *   1. edges_g  — connector lines, pointer-events:none
	 *   2. labels_g — text labels, pointer-events:none
	 *   3. nodes_g  — coloured squares, receives mouse events
	 *
	 * Separating labels into their own non-interactive layer prevents text
	 * from swallowing mouse events that should reach the canvas behind it.
	 *
	 * @param {object}                             data       { nodes, edges }
	 * @param {Map<string, {x:number, y:number}>}  positions  output of _compute_radial
	 */
	_build_radial_svg(data, positions) {
		// Visual dimensions per role
		const NODE_SZ     = { root: 68, group: 52, item: 60, leaf: 40 };
		const TEXT_HEIGHT = { root: 38, group: 38, item: 52, leaf: 32 };
		const TEXT_HPAD   = { root: 72, group: 64, item: 66, leaf: 52 };

		// Compute the bounding box of all placed nodes (including labels below)
		let min_x = Infinity, min_y = Infinity, max_x = -Infinity, max_y = -Infinity;
		for (const n of data.nodes) {
			const p = positions.get(n.id);
			if (!p) continue;
			const role = n.role || "leaf";
			const half = (NODE_SZ[role] || 40) / 2;
			min_x = Math.min(min_x, p.x - TEXT_HPAD[role]);
			min_y = Math.min(min_y, p.y - half - 12);
			max_x = Math.max(max_x, p.x + TEXT_HPAD[role]);
			max_y = Math.max(max_y, p.y + half + TEXT_HEIGHT[role] + 12);
		}

		const SVG_NS = "http://www.w3.org/2000/svg";
		const svg    = this.$svg[0];
		svg.innerHTML = "";

		// Arrowhead markers — one per colour so the head matches the target document
		const defs = document.createElementNS(SVG_NS, "defs");
		for (const c of DT_COLORS) {
			const marker = document.createElementNS(SVG_NS, "marker");
			marker.setAttribute("id",           `dt-arrow-${c}`);
			marker.setAttribute("viewBox",      "0 0 10 10");
			marker.setAttribute("markerUnits",  "userSpaceOnUse");
			marker.setAttribute("markerWidth",  "10");
			marker.setAttribute("markerHeight", "10");
			marker.setAttribute("refX",         "10");
			marker.setAttribute("refY",         "5");
			marker.setAttribute("orient",       "auto");
			const arrow_path = document.createElementNS(SVG_NS, "path");
			arrow_path.setAttribute("d",     "M0,1 L10,5 L0,9 L2.5,5 z");
			arrow_path.setAttribute("class", `dt-arrow-${c}`);
			marker.appendChild(arrow_path);
			defs.appendChild(marker);
		}
		svg.appendChild(defs);

		// Single root group — _apply_vp sets its transform for pan/zoom
		const root_g = document.createElementNS(SVG_NS, "g");
		root_g.setAttribute("id", "dt-root");
		svg.appendChild(root_g);

		this._build_legend(data);

		/** Shorthand: create an SVG element with given attributes. */
		const mk = (tag, attrs = {}) => {
			const el = document.createElementNS(SVG_NS, tag);
			for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
			return el;
		};

		// Three layers — order matters for z-index and pointer-events
		const edges_g  = mk("g", { "pointer-events": "none" });
		const labels_g = mk("g", { "pointer-events": "none" });
		const nodes_g  = mk("g");
		root_g.appendChild(edges_g);
		root_g.appendChild(labels_g);
		root_g.appendChild(nodes_g);

		/**
		 * Identify the placed centre root nid.
		 *
		 * Python emits edges like SO-001 → SOI-001 (root → item).  When the
		 * user visualises a DN, SO-001 is NOT placed in positions (only the DN
		 * is the centre root).  Any edge whose "from" isn't placed is registered
		 * under the visible centre root so that dragging the centre node also
		 * moves the unplaced-root → item lines correctly.
		 */
		const _mr = data.nodes.find(n => n.role === "root" &&
				n.doctype === this.doctype && n.name === this.docname) ||
			data.nodes.find(n => n.role === "root");
		const main_root_nid = _mr ? _mr.id : null;

		// Index nodes by id for role lookups during edge drawing
		const node_meta = {};
		for (const n of data.nodes) node_meta[n.id] = n;

		/**
		 * Node geometry — centre plus a hit box (square + text label below).
		 * nid → { nx, ny, half, bottom, g_el, lbl_g }
		 * g_el / lbl_g are attached later when the node is rendered.
		 */
		const node_dom = new Map();
		for (const n of data.nodes) {
			const p = positions.get(n.id);
			if (!p) continue;
			const role  = n.role || "leaf";
			const half  = (NODE_SZ[role] || 40) / 2;
			const lines = role === "item"
				? (n.item_code && n.item_name && n.item_code !== n.item_name ? 2 : 1)
				: (n.status ? 2 : 1);
			node_dom.set(n.id, { nx: p.x, ny: p.y, half, bottom: half + 8 + (lines === 2 ? 30 : 16) });
		}

		/**
		 * Edge tracking — nid → [edge] so dragging / nudging a node can re-layout
		 * every connector attached to it.
		 * Unplaced "from" nodes (e.g. SO when visualising a DN) are attached to
		 * the main root so their lines follow when the centre node is dragged.
		 */
		const node_edges = new Map();
		const _track = (nid, ed) => {
			if (!node_edges.has(nid)) node_edges.set(nid, []);
			node_edges.get(nid).push(ed);
		};
		this._node_dom   = node_dom;
		this._node_edges = node_edges;

		for (const e of data.edges) {
			const from_id = positions.has(e.from) ? e.from : main_root_nid;
			const to_meta = node_meta[e.to];
			if (!from_id || !to_meta || !positions.has(e.to) || from_id === e.to) continue;

			const color = dt_color(to_meta.doctype);
			const line  = mk("line", {
				"class": "dt-edge",
				"style": dt_color_vars(to_meta.doctype),
				"marker-end": `url(#dt-arrow-${color})`,
				...(e.dashed ? { "stroke-dasharray": "5,4" } : {}),
			});
			edges_g.appendChild(line);

			// Quantity label on root/group → item edges — floated above the arrow line
			let qty_t = null;
			if (to_meta.role === "item" && to_meta.qty != null) {
				qty_t = mk("text", {
					"class": "dt-qty-label",
					"text-anchor": "middle", "dominant-baseline": "middle",
				});
				qty_t.textContent = String(to_meta.qty);
				// Offset + target node id for the collision resolver
				qty_t._loff       = 10;
				qty_t._node_to_id = e.to;
				labels_g.appendChild(qty_t);
			}

			const ed = { line, from: from_id, to: e.to, qty_t };
			this._layout_edge(ed);
			_track(from_id, ed);
			_track(e.to, ed);
		}

		/**
		 * Text helper — appends an SVG <text> to parent.
		 * Coordinates are relative to the parent group's origin.
		 */
		const lbl = (parent, x, y, txt, opts = {}) => {
			const el = mk("text", {
				x, y,
				"text-anchor":       "middle",
				"dominant-baseline": opts.baseline || "auto",
				"font-size":         opts.size     || "10",
				...(opts.cls ? { "class": opts.cls } : {}),
			});
			el.textContent = txt;
			parent.appendChild(el);
		};

		// Render each node
		for (const n of data.nodes) {
			const pos = positions.get(n.id);
			if (!pos) continue;

			const role      = n.role || "leaf";
			const sz        = NODE_SZ[role] || 40;
			const half      = sz / 2;
			const rx        = role === "leaf" ? "6" : "10";
			const is_origin = (n.doctype === this.doctype && n.name === this.docname);

			/**
			 * Node group — positioned with a transform so dragging only needs
			 * to update the transform, not every child element.
			 * All child geometry is relative to (0, 0) = square centre.
			 */
			const g_el = mk("g", {
				"data-nid":  n.id,
				"class":     `dt-node dt-${role}`,
				"style":     dt_color_vars(n.doctype),
				"transform": `translate(${pos.x},${pos.y})`,
			});

			// Highlight ring around the document that was opened
			if (is_origin) {
				g_el.appendChild(mk("rect", {
					x: -half - 5, y: -half - 5, width: sz + 10, height: sz + 10,
					rx: String(Number(rx) + 4), "class": "dt-ring",
				}));
			}

			// Coloured square
			g_el.appendChild(mk("rect", {
				x: -half, y: -half, width: sz, height: sz, rx, "class": "dt-sq",
			}));

			// Doctype abbreviation centred inside the square
			// Item-role nodes show the child-table abbreviation (SOI, MRI, POI …)
			const abbr = role === "item" ? dt_item_abbrev(n.doctype, n.abbrev) : dt_abbrev(n.doctype);
			lbl(g_el, 0, 1, abbr, {
				size: role === "leaf" ? "9" : "11",
				baseline: "middle", cls: "dt-abbr",
			});

			// Native tooltip: doctype (or child table) + document
			const tip = mk("title");
			tip.textContent = role === "item"
				? `${_t(dt_child(n.doctype))} (${dt_child(n.doctype)}) · ${n.docname}`
				: `${dt_label(n.doctype)} · ${n.name}${n.title && n.title !== n.name ? ` · ${n.title}` : ""}`;
			g_el.appendChild(tip);

			// Hover — highlight the connectors of this node, dim the rest
			g_el.addEventListener("mouseenter", () => {
				this.$wrap.addClass("dt-focus");
				(node_edges.get(n.id) || []).forEach(ed => ed.line.classList.add("is-active"));
			});
			g_el.addEventListener("mouseleave", () => {
				this.$wrap.removeClass("dt-focus");
				(node_edges.get(n.id) || []).forEach(ed => ed.line.classList.remove("is-active"));
			});

			/**
			 * Mousedown starts a node drag.
			 * We read the CURRENT transform (not initial pos) so repeated drags
			 * accumulate correctly.  The click/drag distinction is resolved on
			 * mouseup via the `moved` flag.
			 */
			g_el.addEventListener("mousedown", (ev) => {
				ev.stopPropagation();
				this.$wrap.css("cursor", "grabbing");
				const t = g_el.getAttribute("transform").match(/translate\(([^,]+),([^)]+)\)/);
				this._node_drag = {
					node:  n,
					g_el,
					lbl_g: g_el.__lbl_g,
					ox:    ev.clientX,
					oy:    ev.clientY,
					sx:    t ? parseFloat(t[1]) : pos.x,
					sy:    t ? parseFloat(t[2]) : pos.y,
					moved: false,
				};
			});

			nodes_g.appendChild(g_el);

			/**
			 * Label group — same transform as the node group but lives in
			 * labels_g (pointer-events:none) so mouse events pass through
			 * to the canvas background beneath it.
			 * g_el.__lbl_g links the two groups for synchronised drag.
			 */
			const lbl_g = mk("g", { transform: `translate(${pos.x},${pos.y})` });
			g_el.__lbl_g = lbl_g;

			const below = half + 8;

			if (role === "root" || role === "group") {
				lbl(lbl_g, 0, below + 11, n.name,   { size: "10", cls: "dt-node-lbl dt-lbl-title" });
				if (n.status)
					lbl(lbl_g, 0, below + 25, __(n.status), { size: "8.5", cls: "dt-lbl-sub" });

			} else if (role === "item") {
				lbl(lbl_g, 0, below + 11, n.item_name || n.item_code || "",
					{ size: "10", cls: "dt-node-lbl dt-lbl-title" });
				if (n.item_code && n.item_name && n.item_code !== n.item_name)
					lbl(lbl_g, 0, below + 24, n.item_code, { size: "8.5", cls: "dt-node-lbl dt-lbl-sub" });

			} else {
				lbl(lbl_g, 0, below + 11, n.name,   { size: "9.5", cls: "dt-node-lbl dt-lbl-title" });
				if (n.status)
					lbl(lbl_g, 0, below + 24, __(n.status), { size: "8", cls: "dt-lbl-sub" });
			}

			labels_g.appendChild(lbl_g);
			// Register node DOM refs so _resolve_overlaps() can nudge positions
			Object.assign(node_dom.get(n.id), { g_el, lbl_g });
		}

		/**
		 * Fit the graph to the viewport.
		 * Scale is chosen so the entire bounding box fits with `pad` px of margin.
		 * Translation centres the bounding box inside the canvas.
		 */
		const pad     = 140;
		const total_w = max_x - min_x + pad * 2;
		const total_h = max_y - min_y + pad * 2;
		const cw      = this.$wrap.width();
		const ch      = this.$wrap.height();
		const scale   = Math.min(1, Math.min(cw / total_w, ch / total_h));

		this._vp = {
			x: (cw - total_w * scale) / 2 + (pad - min_x) * scale,
			y: (ch - total_h * scale) / 2 + (pad - min_y) * scale,
			scale,
		};
		this._fit_vp = { ...this._vp };
		this._apply_vp();

		// Collision resolver — runs after the browser has laid out SVG text
		// so getBoundingClientRect() returns accurate values.
		requestAnimationFrame(() => this._resolve_overlaps());

		// Clicking the canvas background closes the side panel
		this.$wrap.off("click.dt-panel").on("click.dt-panel", (e) => {
			if (!$(e.target).closest("[data-nid]").length) this.$panel.hide();
		});
	}

	// Legend overlay

	_build_legend(data) {
		this.$wrap.find(".dt-legend").remove();
		const $legend = $(`<div class="dt-overlay dt-legend"></div>`).appendTo(this.$wrap);
		const esc     = frappe.utils.escape_html;
		const entry   = (swatch, label, off = false) => $legend.append(`
			<span class="dt-legend-item${off ? " dt-legend-off" : ""}">${swatch}${esc(label)}</span>
		`);
		const square  = (cls, style = "") => `<span class="dt-swatch ${cls}" style="${style}"></span>`;
		const arrow   = (dash) => `
			<svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true">
				<line x1="1" y1="5" x2="15" y2="5" class="dt-legend-edge" ${dash ? 'stroke-dasharray="3,2"' : ""}/>
				<path d="M12,1 L21,5 L12,9 L14,5 z" class="dt-legend-edge-head"/>
			</svg>`;

		// Present doctypes: known ones in flow order first, then the rest alphabetically
		const present  = [...new Set(data.nodes.map(n => n.doctype))];
		const known    = Object.keys(DOCTYPE_CFG);
		const doctypes = [
			...known.filter(dt => present.includes(dt)),
			...present.filter(dt => !known.includes(dt)).sort(),
		];
		const item_dts = new Set(data.nodes.filter(n => n.role === "item").map(n => n.doctype));

		entry(square("dt-root"), _t("Current Document"));
		if (item_dts.size) entry(square("dt-item"), _t("Item Row (border = document colour)"));
		entry(arrow(false), _t("Points to the related document"));
		if (data.edges.some(e => e.dashed)) entry(arrow(true), _t("Direct link (skips a step)"));
		$legend.append(`<span class="dt-legend-sep"></span>`);
		doctypes.forEach(dt => entry(square("", dt_color_vars(dt)), `${dt_abbrev(dt)} · ${dt_label(dt)}`));
		if (item_dts.size) {
			$legend.append(`<span class="dt-legend-sep"></span>`);
			known.filter(dt => item_dts.has(dt)).forEach(dt => entry(
				square("dt-item", dt_color_vars(dt)),
				`${dt_item_abbrev(dt)} · ${_t("Child Table")}: ${_t(dt_child(dt))}`
			));
		}
	}

	// Side panel

	/**
	 * Show the detail panel for a clicked node.
	 * For document nodes, also fetches and displays the item list.
	 *
	 * @param {object} node  node data object from the backend
	 */
	show_panel(node) {
		const $p     = this.$panel;
		const esc    = frappe.utils.escape_html;
		const abbrev = node.role === "item"
			? dt_item_abbrev(node.doctype, node.abbrev)
			: dt_abbrev(node.doctype);
		const child_html = (child) => `${esc(_t(child))} <span class="dt-tech-name">(${esc(child)})</span>`;
		const title  = node.role === "item"
			? esc(node.item_name || node.item_code)
			: esc(node.name);
		const status = node.status
			? `<span class="indicator-pill ${frappe.utils.guess_colour(node.status)}">${esc(__(node.status))}</span>`
			: "";

		$p.html(`
			<div class="dt-panel-head">
				<span class="dt-badge" style="${dt_color_vars(node.doctype)}">${abbrev}</span>
				<span class="dt-panel-title">${title}</span>
				<button class="btn btn-default btn-xs icon-btn" id="dt-panel-close" title="${_t("Close")}">
					${frappe.utils.icon("es-line-close", "sm")}
				</button>
			</div>
			${node.role === "item" ? `
				<dl class="dt-panel-meta">
					<dt>${_t("Item Code")}</dt><dd>${esc(node.item_code || "")}</dd>
					<dt>${_t("Qty")}</dt><dd>${node.qty != null ? node.qty : "—"} ${esc(node.uom || "")}</dd>
					<dt>${_t("Child Table")}</dt><dd>${child_html(dt_child(node.doctype))}</dd>
					<dt>${esc(dt_label(node.doctype))}</dt><dd><a href="${node.url}" target="_blank">${esc(node.docname)}</a></dd>
				</dl>
			` : `
				${node.title && node.title !== node.name ? `<div style="margin-bottom:8px">${esc(node.title)}</div>` : ""}
				${status ? `<div style="margin-bottom:12px">${status}</div>` : ""}
			`}
			<a class="btn btn-default btn-xs" href="${node.url}" target="_blank">
				${_t("Open {0}", [dt_label(node.doctype)])} ${frappe.utils.icon("es-line-arrow-up-right", "xs")}
			</a>
			${node.role !== "item" ? `
				<div class="dt-section-title" id="dt-panel-items-title">${_t("Items")}</div>
				<div id="dt-panel-items"><span class="dt-empty">${_t("Loading…")}</span></div>
			` : ""}
		`);
		$p.find("#dt-panel-close").on("click", () => $p.hide());
		$p.show();

		// Fetch item rows for document nodes (not needed for item-role nodes)
		if (node.role !== "item") {
			frappe.call({
				method: `${DT_METHOD}.get_document_items`,
				args: { doctype: node.doctype, docname: node.name },
				callback: (r) => {
					const res   = (r && r.message) || {};
					const items = res.items || [];
					const $tgt  = $p.find("#dt-panel-items");
					if (res.child_doctype) {
						$p.find("#dt-panel-items-title").html(
							`${_t("Items")} · ${_t("Child Table")}: ${child_html(res.child_doctype)}`
						);
					}
					if (!items.length) {
						$tgt.html(`<span class="dt-empty">${_t("No items")}</span>`);
						return;
					}
					const rows = items.map(it => {
						const qty = it.qty            != null ? it.qty
						          : it.planned_qty     != null ? it.planned_qty
						          : it.transferred_qty != null ? it.transferred_qty
						          : "—";
						return `<tr>
							<td>${esc(it.item_code || "")}</td>
							<td class="dt-num">${qty}</td>
						</tr>`;
					}).join("");
					$tgt.html(`
						<table class="dt-items-table">
							<thead><tr>
								<th>${_t("Item")}</th>
								<th class="dt-num">${_t("Qty")}</th>
							</tr></thead>
							<tbody>${rows}</tbody>
						</table>
					`);
				},
			});
		}
	}
}
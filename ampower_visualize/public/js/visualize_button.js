// Copyright (c) 2026, Ambibuzz Technologies LLP and contributors
// For license information, please see license.txt

(() => {
	if (window.ampower_visualize_button_loaded) return;
	window.ampower_visualize_button_loaded = true;

	const VISUALIZE_ICON = `<svg class="icon icon-sm" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M20 23h-8.14a4.2 4.2 0 0 0-.43-1L22 11.43a3.86 3.86 0 0 0 2 .57a4 4 0 1 0-3.86-5h-8.28a4 4 0 1 0 0 2h8.28a4.2 4.2 0 0 0 .43 1L10 20.57A3.86 3.86 0 0 0 8 20a4 4 0 1 0 3.86 5H20v3h8v-8h-8ZM8 10a2 2 0 1 1 2-2a2 2 0 0 1-2 2m16-4a2 2 0 1 1-2 2a2 2 0 0 1 2-2M8 26a2 2 0 1 1 2-2a2 2 0 0 1-2 2m14-4h4v4h-4Z"/></svg>`;

	/** Same rule as ampower_visualize.traceability.is_transaction_doctype (lists come from boot). */
	const is_transaction = (meta) => {
		const cfg = frappe.boot.ampower_visualize || { include: [], exclude: [] };
		if (!meta || meta.istable || meta.issingle || meta.is_virtual) return false;
		if (cfg.exclude.includes(meta.name)) return false;
		return Boolean(meta.is_submittable) || cfg.include.includes(meta.name);
	};

	const add_visualize_button = (frm) => {
		const $icon_group = frm.page && frm.page.icon_group;
		if (!$icon_group) return;
		$icon_group.find(".visualize-doc").remove();
		if (frm.is_new() || !is_transaction(frm.meta)) return;

		const $button = $(`<button class="text-muted btn btn-default icon-btn visualize-doc">${VISUALIZE_ICON}</button>`)
			.on("click", () => {
				frappe.route_options = { doctype: frm.doctype, docname: frm.docname };
				frappe.set_route("document-traceability");
			})
			.attr("title", __("Visualize", null, "Document Traceability"))
			.tooltip({ delay: { show: 600, hide: 100 }, trigger: "hover" });

		const $print = $icon_group.find('use[href="#icon-printer"]').closest("button");
		if ($print.length) $button.insertBefore($print);
		else $button.appendTo($icon_group);
		$icon_group.removeClass("hide");
	};

	// Fired by every form after the toolbar (incl. print icon) is drawn, before doctype "refresh" handlers
	$(document).on("form-refresh", (e, frm) => add_visualize_button(frm));
})();

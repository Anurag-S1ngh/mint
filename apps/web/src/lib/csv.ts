/** Saves a table as a file that spreadsheets open. */
export function downloadCsv(name: string, rows: (string | number | null)[][]) {
	const text = rows.map((row) => row.map(cell).join(",")).join("\r\n");
	// The mark at the start makes Excel read names like "Zoë" correctly.
	const url = URL.createObjectURL(
		new Blob([`\uFEFF${text}`], { type: "text/csv" }),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	link.click();
	URL.revokeObjectURL(url);
}

function cell(value: string | number | null) {
	if (typeof value === "number") return String(value);
	// Names come from strangers, and a spreadsheet would run "=…" as a formula.
	const text = String(value ?? "").replace(/^(?=[=+\-@\t\r])/, "'");
	return `"${text.replaceAll('"', '""')}"`;
}

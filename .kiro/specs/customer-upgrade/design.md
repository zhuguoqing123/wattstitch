# Customer upgrade — design

- `PRESETS` in app-core.js: static room lists (Chinese names, typical dimensions).
- `exportSheetData(home, companyName)`: pure aggregation of a `sizeHome()` result; the sheet renders from it so totals can never drift from the sizing table (property P9).
- Mobile fix is CSS-only: first table column wraps anywhere with a min width; room-row grid uses minmax(0, …) so inputs cannot push the row wide.
- Export sheet is a styled section toggled visible; `@media print` isolates it for PDF.
- Preset validity is property P8 (positive dimensions, units cover load).

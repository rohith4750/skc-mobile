import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Colors } from '../../theme/colors';
import { PrepItem, PrepSheet, describePrepQuantity, formatDayLong, formatTime } from './eventUtils';

const esc = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const itemRows = (items: PrepItem[]) =>
  items
    .map((item, idx) => {
      const notes = item.orders
        .filter((o) => o.customization)
        .map((o) => `<div class="note">${o.serialNumber ? `#${esc(o.serialNumber)} ` : ''}${esc(o.customerName)}: ${esc(o.customization)}</div>`)
        .join('');
      const orders = item.orders
        .map((o) => `${o.serialNumber ? `#${esc(o.serialNumber)} ` : ''}${esc(o.customerName)}${o.plates ? ` (${o.plates})` : ''}`)
        .join(', ');
      return `
        <tr>
          <td class="num">${idx + 1}</td>
          <td>
            <div class="item">${esc(item.name)}</div>
            ${item.nameTelugu ? `<div class="sub">${esc(item.nameTelugu)}</div>` : ''}
            ${notes}
          </td>
          <td class="qty">${esc(describePrepQuantity(item) || `${item.totalQuantity}`)}</td>
          <td class="sub">${orders}</td>
          <td class="tick"></td>
        </tr>`;
    })
    .join('');

/** Printable kitchen prep sheet for one day, grouped by meal. */
export const buildPrepSheetHtml = (sheet: PrepSheet, opts: { includeQuotations: boolean }) => {
  const mealsHtml = sheet.meals
    .map((meal) => {
      const events = meal.events
        .map(
          (e) =>
            `<li><b>${esc(e.title)}</b>${e.time ? ` · ${esc(formatTime(e.time))}` : ''}${
              e.plates ? ` · ${e.plates} plates` : ''
            }${e.venue ? ` · ${esc(e.venue)}` : ''}${e.status === 'quotation' ? ' · <i>quotation</i>' : ''}</li>`
        )
        .join('');
      return `
        <section>
          <div class="meal-head">
            <span>${esc(meal.label)}</span>
            <span class="meal-meta">${meal.plates ? `${meal.plates} plates · ` : ''}${meal.events.length} event(s) · ${meal.items.length} dish(es)</span>
          </div>
          <ul class="events">${events}</ul>
          <table>
            <thead><tr><th>#</th><th>Dish</th><th>Required</th><th>Orders</th><th>Done</th></tr></thead>
            <tbody>${itemRows(meal.items)}</tbody>
          </table>
        </section>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif; color: ${Colors.text}; margin: 24px; font-size: 12px; }
  .brand { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid ${Colors.primary}; padding-bottom: 8px; }
  .brand h1 { margin: 0; font-size: 20px; color: ${Colors.primary}; letter-spacing: 0.5px; }
  .brand .co { font-size: 10px; font-weight: 700; letter-spacing: 1px; color: ${Colors.textSecondary}; text-transform: uppercase; }
  .brand .date { font-size: 14px; font-weight: 700; text-align: right; }
  .stats { display: flex; gap: 10px; margin: 14px 0 4px; }
  .stat { flex: 1; border: 1px solid ${Colors.border}; border-radius: 8px; padding: 8px 10px; }
  .stat b { display: block; font-size: 18px; color: ${Colors.primary}; }
  .stat span { font-size: 10px; color: ${Colors.textSecondary}; text-transform: uppercase; letter-spacing: 0.6px; }
  section { margin-top: 18px; page-break-inside: auto; }
  .meal-head { display: flex; justify-content: space-between; align-items: baseline; background: ${Colors.primaryLight}; color: ${Colors.primary}; padding: 6px 10px; border-radius: 6px; font-weight: 800; font-size: 13px; text-transform: uppercase; }
  .meal-meta { font-size: 10px; font-weight: 600; text-transform: none; color: ${Colors.textSecondary}; }
  ul.events { margin: 6px 0 8px; padding-left: 18px; color: ${Colors.textSecondary}; }
  ul.events li { margin: 2px 0; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.6px; color: ${Colors.textSecondary}; border-bottom: 1.5px solid ${Colors.text}; padding: 4px 6px; }
  td { border-bottom: 1px solid ${Colors.border}; padding: 6px; vertical-align: top; }
  tr { page-break-inside: avoid; }
  .num { width: 22px; color: ${Colors.textTertiary}; }
  .item { font-weight: 700; font-size: 12.5px; }
  .sub { font-size: 10px; color: ${Colors.textSecondary}; }
  .qty { font-weight: 700; white-space: nowrap; }
  .note { font-size: 10px; font-style: italic; color: ${Colors.purple}; margin-top: 2px; }
  .tick { width: 36px; border-left: 1px dashed ${Colors.border}; }
  .foot { margin-top: 20px; font-size: 9px; color: ${Colors.textTertiary}; text-align: center; }
</style>
</head>
<body>
  <div class="brand">
    <div>
      <div class="co">Srivatsasa & Koundinya Caterers</div>
      <h1>Kitchen Prep List</h1>
    </div>
    <div class="date">${esc(formatDayLong(sheet.dateKey))}</div>
  </div>
  <div class="stats">
    <div class="stat"><b>${sheet.orderCount}</b><span>Events</span></div>
    <div class="stat"><b>${sheet.totalPlates.toLocaleString('en-IN')}</b><span>Plates</span></div>
    <div class="stat"><b>${sheet.items.length}</b><span>Dishes</span></div>
    <div class="stat"><b>${sheet.meals.length}</b><span>Meals</span></div>
  </div>
  ${mealsHtml || '<p>No dishes to prepare for this day.</p>'}
  <div class="foot">Pending &amp; in-progress orders${opts.includeQuotations ? ' + quotations' : ''} · generated ${esc(
    new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  )}</div>
</body>
</html>`;
};

/** Renders the prep sheet to PDF and opens the share sheet. Throws on failure. */
export const sharePrepSheetPdf = async (sheet: PrepSheet, opts: { includeQuotations: boolean }) => {
  const html = buildPrepSheetHtml(sheet, opts);
  const { uri } = await Print.printToFileAsync({ html });
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: `Kitchen prep · ${formatDayLong(sheet.dateKey)}`,
    UTI: 'com.adobe.pdf',
  });
};

import type { MaterialRow } from '../../utils/materialPlan';
import { formatQty } from '../inventory/inventoryUtils';

const esc = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Printable list of what to buy. Quantities only, so it can be sent to a supplier. */
export const buildShoppingListHtml = (rows: MaterialRow[], title: string, subtitle: string) => `
  <html><head><meta charset="utf-8" /><style>
    body { font-family: -apple-system, Arial, sans-serif; padding: 28px; color: #2A1418; }
    .brand { font-size: 11px; letter-spacing: 1.4px; color: #7A0518; font-weight: 700; text-transform: uppercase; }
    h1 { margin: 4px 0 6px; font-size: 22px; }
    .meta { font-size: 12.5px; color: #665255; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { border-bottom: 1px solid #E6DAC4; padding: 9px 8px; font-size: 13.5px; text-align: left; }
    th { background: #F3ECE0; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.6px; color: #665255; }
    .qty { text-align: right; font-weight: 700; white-space: nowrap; }
    .tick { width: 22px; }
    .box { width: 14px; height: 14px; border: 1.5px solid #665255; border-radius: 3px; }
  </style></head><body>
    <div class="brand">Srivatsasa &amp; Koundinya Caterers · Shopping list</div>
    <h1>${esc(title)}</h1>
    <div class="meta">${esc(subtitle)}</div>
    <table>
      <thead><tr><th>#</th><th>Material</th><th class="qty">Quantity</th><th class="tick"></th></tr></thead>
      <tbody>${rows
        .map(
          (r, i) =>
            `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td class="qty">${esc(formatQty(r.buy))} ${esc(r.unit)}</td><td class="tick"><div class="box"></div></td></tr>`
        )
        .join('')}</tbody>
    </table>
  </body></html>`;

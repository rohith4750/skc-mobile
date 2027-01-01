/**
 * Printable menu boards: one 16 cm × 6.5 cm card per dish on the order, showing the SKC logo and the dish name in English. Four boards fit on
 * an A4 page, five on Legal.
 */

export const BOARD_WIDTH_CM = 16;
export const BOARD_HEIGHT_CM = 6.5;

export type PaperSize = 'a4' | 'legal';

/** Page geometry per paper: size in mm, in points (for expo-print) and boards per page. */
export const PAPERS: Record<PaperSize, { label: string; mmW: number; mmH: number; ptW: number; ptH: number; perPage: number; gapMm: number; padMm: number }> = {
  a4: { label: 'A4', mmW: 210, mmH: 297, ptW: 595, ptH: 842, perPage: 4, gapMm: 5, padMm: 8 },
  legal: { label: 'Legal', mmW: 216, mmH: 356, ptW: 612, ptH: 1008, perPage: 5, gapMm: 3.5, padMm: 6 },
};

const esc = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Telugu (and other non-Latin) script and control/bidi chars are stripped so boards are always clean English. */
const toEnglishName = (raw: unknown) =>
  String(raw ?? '')
    .replace(/[^\u0020-\u007E\u00A0-\u024F]/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Distinct English dish names of every menu item on the order (sessions and stalls), in menu order. */
export function getStallItemNames(order: any): string[] {
  const items: any[] = Array.isArray(order?.items) ? order.items : [];
  const seen = new Set<string>();
  const names: string[] = [];
  items.forEach((i) => {
    const name = toEnglishName(i?.menuItem?.name || i?.menuItemName || i?.name);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key);
    names.push(name);
  });
  return names;
}

const CORNER = (rot: number, pos: string) => `
  <svg class="corner" style="${pos} transform: rotate(${rot}deg);" viewBox="0 0 20 20" width="20" height="20">
    <path d="M2 18 C2 8 8 2 18 2" fill="none" stroke="#c9953a" stroke-width="1.1"/>
    <circle cx="4" cy="4" r="1.6" fill="#7a1f1f"/>
    <circle cx="9" cy="4" r="1" fill="#c9953a"/>
    <circle cx="4" cy="9" r="1" fill="#c9953a"/>
  </svg>`;

const boardHtml = (name: string) => {
  const len = name.length;
  const fontSize = len <= 12 ? 12 : len <= 18 ? 10 : len <= 26 ? 8 : len <= 38 ? 6.5 : len <= 52 ? 5.2 : 4.5; // mm
  return `
  <div class="board">
    <div class="frame-gold"><div class="frame-maroon"><div class="frame-thin">
      ${CORNER(0, 'top:2mm;left:2mm;')}
      ${CORNER(90, 'top:2mm;right:2mm;')}
      ${CORNER(270, 'bottom:2mm;left:2mm;')}
      ${CORNER(180, 'bottom:2mm;right:2mm;')}
      <div class="logo-col"><div class="logo"></div></div>
      <div class="vline"><span class="vdot"></span></div>
      <div class="title-col">
        <div class="rule top"><i></i><b></b><i></i></div>
        <div class="title" style="font-size:${fontSize}mm;">${esc(name.toUpperCase())}</div>
        <div class="rule bottom"><i></i><b class="ring"></b><i></i></div>
      </div>
    </div></div></div>
  </div>`;
};

/** Builds the printable boards for the given (already edited / selected) names. */
export function buildStallBoardsHtml(
  rawNames: string[],
  opts: { logoDataUri?: string | null; preview?: boolean; baseUrl?: string; paper?: PaperSize } = {}
): string {
  const { logoDataUri, preview = false, baseUrl = 'https://www.skccaterers.in', paper = 'a4' } = opts;
  const P = PAPERS[paper];
  const names = rawNames.map((n) => toEnglishName(n)).filter(Boolean);
  // Bundled logo (works offline); falls back to the website copy.
  const logoSrc = logoDataUri || `${baseUrl}/images/logo.jpg`;
  const pages: string[] = [];
  for (let i = 0; i < names.length; i += P.perPage) {
    pages.push(
      `<div class="page">${names
        .slice(i, i + P.perPage)
        .map((n) => boardHtml(n))
        .join('')}</div>`
    );
  }

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  ${preview ? '<meta name="viewport" content="width=device-width, initial-scale=0.55, maximum-scale=3">' : ''}
  <style>
    @page { size: ${P.mmW}mm ${P.mmH}mm; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body { background: #fff; }
    body { font-family: 'Georgia', 'Times New Roman', serif; }
    .page { width: ${P.mmW}mm; height: ${P.mmH}mm; padding: ${P.padMm}mm 0; display: flex; flex-direction: column; align-items: center; gap: ${P.gapMm}mm; page-break-after: always; break-after: page; overflow: hidden; }
    .page:last-child { page-break-after: auto; break-after: auto; }
    .board { width: ${BOARD_WIDTH_CM}cm; height: ${BOARD_HEIGHT_CM}cm; flex: 0 0 ${BOARD_HEIGHT_CM}cm; background: #fdf2dc; border-radius: 4mm; position: relative; }
    .frame-gold { position: absolute; inset: 0; border: 0.9mm solid #d9b36a; border-radius: 4mm; padding: 0.9mm; }
    .frame-maroon { width: 100%; height: 100%; border: 0.9mm solid #5e1a1a; border-radius: 3mm; padding: 0.9mm; }
    .frame-thin { position: relative; width: 100%; height: 100%; border: 0.3mm solid #c9953a; border-radius: 2mm; display: flex; align-items: center; }
    .corner { position: absolute; width: 6mm; height: 6mm; }
    .logo-col { flex: 0 0 56mm; display: flex; align-items: center; justify-content: center; }
    .logo { width: 50mm; height: 50mm; display: block; background: url("${logoSrc}") center / contain no-repeat; }
    .vline { position: relative; flex: 0 0 0.3mm; height: 70%; background: #c9953a; }
    .vdot { position: absolute; left: -0.8mm; top: 50%; width: 2mm; height: 2mm; margin-top: -1mm; background: #7a1f1f; transform: rotate(45deg); }
    .title-col { flex: 1; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 0 4mm; position: relative; }
    .title { font-weight: 700; color: #6b1a1a; text-align: center; line-height: 1.1; letter-spacing: 0.3mm; max-width: 100%; word-break: break-word; }
    .rule { position: absolute; left: 0; right: 0; display: flex; align-items: center; justify-content: center; gap: 2mm; }
    .rule.top { top: 9.5mm; } .rule.bottom { bottom: 9.5mm; }
    .rule i { display: block; width: 13mm; height: 0.25mm; background: #c9953a; }
    .rule b { display: block; width: 1.4mm; height: 1.4mm; background: #7a1f1f; transform: rotate(45deg); }
    .rule b.ring { width: 2.4mm; height: 2.4mm; border: 0.3mm solid #c9953a; border-radius: 50%; background: transparent; transform: none; }
  ${
      preview
        ? `html, body { background: #e9e4da; }
    .page { height: auto; width: 100%; padding: 6mm 0; page-break-after: auto; break-after: auto; gap: 6mm; }`
        : ''
    }
  </style>
</head>
<body>${pages.join('')}</body>
</html>`;
}

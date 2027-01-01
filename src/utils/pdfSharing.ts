import { Alert } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { buildOrderPdfHtml } from './order-pdf-html';
import { PAPERS, PaperSize, buildStallBoardsHtml } from './stall-boards-html';
import { getStallBoardLogoDataUri } from './stallBoardLogo';
import { formatDate, formatCurrency } from './utils';

/**
 * Render HTML to a PDF and open the share dialog.
 *
 * On Android the file expo-print writes can be unreadable to the share module
 * ("Not allowed to read file under given URL" / "Missing 'READ' permission"), so
 * the PDF is taken as base64 and written into the app's own cache folder, which
 * is always shareable.
 */
export async function printAndSharePdf(
  html: string,
  opts: { dialogTitle: string; fileName: string; pageSize?: { width: number; height: number } }
): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) {
    Alert.alert('Sharing unavailable', 'Sharing is not available on this device.');
    return false;
  }

  let base64: string | undefined;
  try {
    ({ base64 } = await Print.printToFileAsync({ html, base64: true, ...opts.pageSize }));
  } catch (e) {
    if (!opts.pageSize) throw e;
    // Some devices reject a custom page size; fall back to the default.
    ({ base64 } = await Print.printToFileAsync({ html, base64: true }));
  }
  if (!base64) throw new Error('The PDF could not be generated.');

  const file = new File(Paths.cache, `${opts.fileName}.pdf`);
  if (file.exists) file.delete();
  file.create();
  await file.write(base64, { encoding: 'base64' });

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/pdf',
    dialogTitle: opts.dialogTitle,
    UTI: 'com.adobe.pdf',
  });
  return true;
}

/**
 * Share the chosen menu boards (16 x 6.5 cm cards, English names) as a PDF on A4 or Legal paper.
 * Returns false when there is nothing to print or sharing fails.
 */
export async function shareStallBoardsPdf(names: string[], paper: PaperSize = 'a4'): Promise<boolean> {
  const clean = names.map((n) => n.trim()).filter(Boolean);
  if (clean.length === 0) return false;
  try {
    const logoDataUri = await getStallBoardLogoDataUri();
    const P = PAPERS[paper];
    return await printAndSharePdf(buildStallBoardsHtml(clean, { logoDataUri, paper }), {
      dialogTitle: 'Share menu boards',
      fileName: `menu-boards-${paper}`,
      pageSize: { width: P.ptW, height: P.ptH },
    });
  } catch (error: any) {
    console.error('Menu boards PDF error:', error);
    Alert.alert('Share failed', `Failed to share menu boards: ${error?.message || 'Unknown error'}`);
    return false;
  }
}

export async function shareOrderPdf(order: any, type: 'bill' | 'menu', isQuotation: boolean, bill?: any) {
  try {
    const html = buildOrderPdfHtml(order, {
      useEnglish: true,
      formatDate,
      formatCurrency,
      isQuotation,
      bill,
      hideMenuDetails: type === 'bill',
      hideBillDetails: type === 'menu',
      baseUrl: "https://www.skccaterers.in"
    });

    await printAndSharePdf(html, {
      dialogTitle: `Share ${isQuotation ? 'Quotation' : 'Bill'} - ${type === 'bill' ? 'Summary' : 'Menu'}`,
      fileName: type === 'bill' ? (isQuotation ? 'quotation' : 'bill') : 'menu',
    });
  } catch (error: any) {
    console.error("PDF generation or sharing error:", error);
    Alert.alert('Share failed', `Failed to share PDF: ${error?.message || 'Unknown error'}`);
  }
}

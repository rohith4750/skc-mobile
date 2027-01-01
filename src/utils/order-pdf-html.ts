import { sanitizeMealLabel } from "./utils";

export function buildOrderPdfHtml(
  order: any,
  options: {
    useEnglish: boolean;
    formatDate: (d: string | Date) => string;
    showFinancials?: boolean;
    formatCurrency?: (val: number) => string;
    bill?: any;
    isQuotation?: boolean;
    hideMenuDetails?: boolean;
    hideBillDetails?: boolean;
    baseUrl?: string;
  },
): string {
  const {
    formatDate,
    formatCurrency = (v) => `\u20B9${v.toLocaleString("en-IN")}`,
    bill: externalBill,
    isQuotation = false,
    hideBillDetails = false,
    baseUrl = "https://www.skccaterers.in",
  } = options;

  const themeColor = isQuotation ? "#7c3aed" : "#000000"; // Purple-600 for quotations, Black for bills
  const documentTitle = isQuotation ? "QUOTATION" : "BILL SUMMARY";
  const idLabel = isQuotation ? "Quotation No:" : "Bill No:";

  const customer = order.customer;
  const bill = externalBill || order.bill;
  const mealTypeAmounts = order.mealTypeAmounts as Record<
    string,
    | {
        amount?: number;
        date?: string;
        numberOfMembers?: number;
        services?: string[];
        menuType?: string;
      }
    | number
  > | null;

  // Organize data by Date -> MealTypes/Stalls
  const summaryByDate: Record<string, any[]> = {};

  const esc = (val: any) =>
    String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const safeString = (val: any) => esc(typeof val === "string" ? val : val ?? "");

  const normalizeDate = (d: any): string => {
    if (!d) return "no-date";
    const s = String(d);
    if (s.includes("T")) return s.split("T")[0];
    // If it's YYYY-MM-DD but no T
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substring(0, 10);
    // Otherwise try parsing
    try {
      const date = new Date(s);
      if (isNaN(date.getTime())) return "no-date";
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    } catch {
      return "no-date";
    }
  };

  const addItemToSummary = (date: any, itemData: any) => {
    const dStr = normalizeDate(date);
    if (!summaryByDate[dStr]) summaryByDate[dStr] = [];
    summaryByDate[dStr].push(itemData);
  };

  const sareeSummary: any[] = [];
  
  // Add regular meal sessions
  if (mealTypeAmounts) {
    Object.entries(mealTypeAmounts).forEach(([key, data]) => {
      if (typeof data === "object" && data !== null) {
        const itemData = {
          ...data,
          id: key,
          label: sanitizeMealLabel(data.menuType || key || "Other"),
          type: data.menuType || "other"
        };
        
        if (data.menuType === 'saree') {
          sareeSummary.push(itemData);
        } else {
          addItemToSummary(data.date, itemData);
        }
      }
    });
  }

  // Add stalls if they have a date (or default to event date)
  if (order.stalls && Array.isArray(order.stalls)) {
    order.stalls.forEach((stall: any) => {
      const stallAmt =
        stall.pricingMethod === "plate-based"
          ? (Number(stall.numberOfPlates) || Number(stall.numberOfMembers) || 0) * (Number(stall.platePrice) || 0)
          : Number(stall.manualAmount ?? stall.cost ?? 0) || 0;
      addItemToSummary(stall.date || order.eventDate, {
        ...stall,
        isStall: true,
        menuType: 'stalls',
        label: stall.category || "Stall",
        type: 'stalls',
        amount: stallAmt,
        description: stall.description || '',
        venue: stall.venue || '',
        time: stall.time || '',
        eventName: stall.eventName || ''
      });
    });
  }
  // Sort dates chronologically, keeping undated sessions last.
  const sortedDates = Object.keys(summaryByDate).sort((a, b) => {
    if (a === "no-date" && b === "no-date") return 0;
    if (a === "no-date") return 1;
    if (b === "no-date") return -1;
    return new Date(a).getTime() - new Date(b).getTime();
  });

  // Map items by mealType for easy lookup (exact id or lowercase type fallback)
  const itemsByMealType: Record<string, any[]> = {};
  if (order.items && Array.isArray(order.items)) {
    order.items.forEach((item: any) => {
      const mt = item.mealType || 'other';
      if (!itemsByMealType[mt]) itemsByMealType[mt] = [];
      itemsByMealType[mt].push(item);
    });
  }
  const getSessionItems = (session: any) => {
    const exact = itemsByMealType[session.id];
    if (exact && exact.length > 0) return exact;
    const t = String(session.type || '').toLowerCase();
    if (!t) return [];
    const entry = Object.entries(itemsByMealType).find(([k]) => k.toLowerCase() === t);
    return entry ? entry[1] : [];
  };

  const isMultiEvent = sortedDates.length > 1;

  // Build Summary Rows HTML
  let summaryRowsHtml = "";
  if (sortedDates.length === 0 && sareeSummary.length === 0) {
    // Fallback if no structured data
    summaryRowsHtml = `<tr><td colspan="4" style="text-align:center; padding: 20px;">No specific event details found.</td></tr>`;
  } else {
    sortedDates.forEach((dateStr: string) => {
      // Date Header Row - ONLY SHOW if multi-event
      if (isMultiEvent) {
        summaryRowsHtml += `
            <tr class="pdf-row pdf-section-header" style="background-color: #f3f3f3;">
                <td colspan="4" style="padding: 4px 10px; font-weight: 700; font-size: 11px; border-bottom: 1px solid #000;">
                    Event Date: ${dateStr === "no-date" ? "Date TBD" : esc(formatDate(dateStr))}
                </td>
            </tr>
          `;
      }

      // Sort meals by priority (chronological order)
      const meals = summaryByDate[dateStr].sort((a, b) => {
        // 1. Priority by meal type
        const mealOrders: Record<string, number> = { 
          'breakfast': 1, 
          'lunch': 2, 
          'hi-tea': 3,
          'hi tea': 3,
          'snacks': 4, 
          'tiffin': 5,
          'dinner': 6,
          'session': 7,
          'stalls': 8,
          'other': 9 
        };
        const pa = mealOrders[a.type?.toLowerCase()] || 99;
        const pb = mealOrders[b.type?.toLowerCase()] || 99;
        
        if (pa !== pb) return pa - pb;

        // 2. Secondary sort by time if available
        if (a.time && b.time) {
          return String(a.time).localeCompare(String(b.time));
        }
        return 0;
      });

      meals.forEach((meal) => {
        const count = Number(meal.numberOfPlates || meal.numberOfMembers || meal.count || 0);
        const amount = Number(meal.amount || 0);
        const rate = count > 0 ? amount / count : 0;

        summaryRowsHtml += `
                <tr class="pdf-row">
                    <td style="padding: 5px 10px; font-size: 11px; font-weight: 600; border-bottom: 1px solid #ddd; vertical-align: top;">
                        ${meal.label}
                        ${meal.eventName ? `<span style="font-size: 9px; color: #666; margin-left: 5px;">(${meal.eventName})</span>` : ""}
                        ${meal.time ? `<span style="font-size: 9px; color: #666; margin-left: 5px;">@ ${meal.time}</span>` : ""}
                        <div style="font-size: 9px; color: #333; font-weight: 400; margin-top: 1px;">${formatDate(dateStr)}${meal.venue ? ` • Venue: ${meal.venue}` : ""}</div>
                        ${meal.description ? `<div style="font-size: 8px; color: #7c3aed; font-weight: 500; font-style: italic; margin-top: 2px;">Note: ${meal.description}</div>` : ""}
                    </td>
                    <td style="padding: 5px 10px; font-size: 11px; border-bottom: 1px solid #ddd; text-align: center; font-weight: 500; vertical-align: top;">
                        ${count}
                    </td>
                     <td style="padding: 5px 10px; font-size: 11px; border-bottom: 1px solid #ddd; text-align: center; font-weight: 500; vertical-align: top;">
                        ${rate > 0 ? formatCurrency(rate) : "-"}
                    </td>
                    <td style="padding: 5px 10px; font-size: 11px; font-weight: 700; border-bottom: 1px solid #ddd; text-align: right; vertical-align: top;">
                        ${formatCurrency(amount)}
                    </td>
                </tr>
              `;
      });
    });
  }

  // Build Saree Rows HTML
  let sareeRowsHtml = "";
  let sareeTotal = 0;
  if (sareeSummary.length > 0) {
    sareeSummary.forEach(session => {
        const sessionItems = getSessionItems(session);
        sessionItems.forEach(item => {
            const itemPrice = Number(item.price || 0);
            const qty = Number(item.quantity || 1);
            const unit = item.menuItem?.unit || '';
            const itemName = item.menuItemName || (item.menuItem ? item.menuItem.name : 'Unknown Item');
            sareeTotal += itemPrice * qty;
            sareeRowsHtml += `
                <tr class="pdf-row">
                    <td style="padding: 5px 10px; font-size: 11px; font-weight: 600; border-bottom: 1px solid #ddd; vertical-align: top;">
                        ${esc(itemName)}
                        <div style="font-size: 9px; color: #666; font-weight: 400; margin-top: 1px;">(Saree / Extra)</div>
                    </td>
                    <td style="padding: 5px 10px; font-size: 11px; border-bottom: 1px solid #ddd; text-align: center; font-weight: 500; vertical-align: top;">
                        ${qty} ${esc(unit)}
                    </td>
                     <td style="padding: 5px 10px; font-size: 11px; border-bottom: 1px solid #ddd; text-align: center; font-weight: 500; vertical-align: top;">
                        ${formatCurrency(itemPrice)}
                    </td>
                    <td style="padding: 5px 10px; font-size: 11px; font-weight: 700; border-bottom: 1px solid #ddd; text-align: right; vertical-align: top;">
                        ${formatCurrency(itemPrice * qty)}
                    </td>
                </tr>
            `;
        });
    });
  }

  // Build Menu Details HTML (Separate Section)
  let menuDetailsHtml = "";
  if (sortedDates.length > 0 && !options.hideMenuDetails) {
    menuDetailsHtml = `
      <div class="${hideBillDetails ? '' : 'pdf-page-break-before'}" style="margin-top: 25px;">
        <!-- Running Header for Menu Details Page -->
        <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid ${themeColor}; padding-bottom: 6px; margin-bottom: 20px;">
          <span style="font-size: 11px; font-weight: 800; color: #000; text-transform: uppercase; letter-spacing: 0.5px;">SRIVATSASA & KOUNDINYA CATERERS</span>
          <span style="font-size: 11px; font-weight: 800; color: ${themeColor}; text-transform: uppercase; letter-spacing: 0.5px;">MENU DETAILS</span>
        </div>
        <div style="display: flex; flex-direction: column; gap: 15px;">
    `;

    sortedDates.forEach((dateStr) => {
      const dateDisplay = formatDate(dateStr);
      const meals = summaryByDate[dateStr].filter(m => !m.isStall).sort((a, b) => {
        const mealOrders: Record<string, number> = { 'breakfast': 1, 'lunch': 2, 'hi-tea': 3, 'hi tea': 3, 'snacks': 4, 'tiffin': 5, 'dinner': 6, 'session': 7, 'other': 9 };
        return (mealOrders[a.type?.toLowerCase()] || 99) - (mealOrders[b.type?.toLowerCase()] || 99);
      });

      if (meals.length > 0) {
        if (isMultiEvent) {
          menuDetailsHtml += `
            <div style="font-weight: 700; font-size: 11px; margin-top: 10px; margin-bottom: 5px; color: #333; border-bottom: 1px dashed #ccc; padding-bottom: 5px;">
              📅 Event Date: ${dateDisplay}
            </div>
          `;
        }

        meals.forEach((meal) => {
          const items = getSessionItems(meal);
          if (items.length > 0) {
            menuDetailsHtml += `
              <div class="pdf-row" style="border: 1.5px solid ${themeColor}; padding: 12px; border-radius: 8px; page-break-inside: avoid; break-inside: avoid; background-color: ${isQuotation ? '#fdfdfd' : '#ffffff'};">
                <!-- Meal Header -->
                <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #eee; padding-bottom: 6px; margin-bottom: 10px;">
                  <span style="font-weight: 700; color: ${themeColor}; font-size: 11px; text-transform: uppercase;">
                    ${esc(meal.label)}${meal.eventName ? ` - ${esc(meal.eventName)}` : ''}
                  </span>
                  <div style="font-size: 9px; color: #666; font-weight: 600;">
                    ${meal.time ? `@ ${esc(meal.time)}` : ""}
                    ${(meal.numberOfPlates || meal.numberOfMembers) ? ` • ${meal.numberOfPlates || meal.numberOfMembers} Plates` : ""}
                    ${meal.venue ? ` • 📍 ${esc(meal.venue)}` : ""}
                  </div>
                </div>
                
                ${meal.description ? `<div style="font-size: 9px; color: #666; margin-bottom: 8px; font-style: italic; border-left: 2px solid ${themeColor}; padding-left: 8px;">Note: ${esc(meal.description)}</div>` : ""}
                
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
                  ${items.map((it, idx) => {
                    const name = it.menuItem?.name || "Item";
                    const telugu = it.menuItem?.nameTelugu;
                    const cust = it.customization;
                    return `
                      <div style="font-size: 9px; line-height: 1.4; color: #000; font-weight: 600;">
                        ${idx + 1}. ${esc(name)}${telugu ? `<br/><span style="color: #444; font-size: 8px;">(${esc(telugu)})</span>` : ""}${cust ? `<br/><i style="color: #7c3aed; font-size: 8px;">- ${esc(cust)}</i>` : ""}
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }
        });
      }
    });

    menuDetailsHtml += `
        </div>
      </div>
    `;
  }

  // Financials — use nullish coalescing so an explicit 0 on the bill is never replaced by stale order fields.
  const finalTotal = Number(bill?.totalAmount ?? order.totalAmount ?? 0);
  const finalPaid = Number(bill?.paidAmount ?? order.advancePaid ?? 0);
  const finalRemaining = Number(
    bill?.remainingAmount ?? order.remainingAmount ?? Math.max(0, finalTotal - finalPaid),
  );
  const billNote = (() => {
    if (!bill) return "";
    if (typeof (bill as any).notes === "string" && (bill as any).notes.trim()) {
      return (bill as any).notes.trim();
    }
    const history = Array.isArray((bill as any).paymentHistory)
      ? (bill as any).paymentHistory
      : [];
    const noteEntry = [...history]
      .reverse()
      .find(
        (entry: any) =>
          entry?.source === "bill_note" && typeof entry?.notes === "string",
      );
    return noteEntry?.notes?.trim?.() || "";
  })();

  const idSuffix = String(order.id || "").slice(-6).toUpperCase();
  const billNo =
    bill?.serialNumber != null
      ? `SKC-${bill.serialNumber}`
    : isQuotation
      ? `QT-${idSuffix}`
      : `SKC-${idSuffix}`;

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
      <style>
        * { font-family: 'Poppins', sans-serif !important; box-sizing: border-box; margin: 0; padding: 0; }
        body { -webkit-print-color-adjust: exact; background-color: white; padding: 15px; }
        .pdf-row { page-break-inside: avoid !important; break-inside: avoid !important; }
        table { border-collapse: collapse; page-break-inside: auto; }
        .pdf-page-break-before { page-break-before: always !important; break-before: always !important; }
      </style>
    </head>
    <body>
      <div style="width: 100%; color: #000;">
          
          <!-- HEADER -->
          <div style="margin-bottom: 25px;">
               <!-- Top Info -->
               <div style="font-size: 10px; font-weight: 600; display: flex; justify-content: space-between; margin-bottom: 12px; color: #000;">
                  <span>Telidevara Rajendraprasad</span>
                  <span>ART FOOD ZONE</span>
               </div>

               <!-- Branding Row: Logo + Company Name -->
               <div style="display: flex; align-items: center; justify-content: center; width: 100%; gap: 15px; margin-bottom: 5px;">
                    <div style="flex: 0 0 75px;">
                        <img src="${baseUrl}/images/logo.jpg" alt="SKC Logo" style="width: 75px; height: 75px; object-fit: contain; border-radius: 50%;" />
                    </div>
                    <div style="flex: 1; text-align: center; margin-right: 75px;">
                        <h1 style="font-size: 24px; font-weight: 800; margin: 0; letter-spacing: 0.5px; text-transform: uppercase; color: #000;">SRIVATSASA & KOUNDINYA CATERERS</h1>
                        <div style="font-size: 13px; font-style: italic; font-weight: 600; color: #000; margin-top: 2px;">(Pure Vegetarian)</div>
                    </div>
               </div>
               
               <!-- Registration & Address -->
               <div style="text-align: center; font-size: 9px; line-height: 1.5; color: #000; max-width: 600px; margin: 0 auto; border-top: 1px solid #eee; padding-top: 8px; margin-top: 10px;">
                  <div style="font-weight: 700;">Regd. No. 23619301000331</div>
                  <div>Plot No. 115, Padmavathi Nagar, Bank Colony, Saheb Nagar, Vanasthalipuram, Hyderabad - 500070.</div>
                  <div style="font-weight: 600; margin-top: 2px;">Email: pujyasri1989cya@gmail.com, Cell: 9866525102, 9963691393, 9390015302</div>
               </div>
          </div>

          <!-- CUSTOMER DETAILS -->
          <div style="margin-bottom: 10px;">
               <div style="text-align: center; margin-bottom: 8px;">
                  <div style="font-weight: 800; font-size: 12px; text-transform: uppercase; border-bottom: 1px solid ${themeColor}; display: inline-block; padding-bottom: 2px; color: ${themeColor};">${isQuotation ? 'QUOTATION DETAILS' : 'CUSTOMER DETAILS'}</div>
               </div>

               <div style="font-size: 11px; line-height: 1.4; max-width: 600px; margin: 0 auto;">
                   <div style="display: flex; margin-bottom: 2px;">
                      <div style="width: 120px; font-weight: 600;">Name:</div>
                      <div style="font-weight: 500;">${safeString(customer?.name)}</div>
                  </div>
                   <div style="display: flex; margin-bottom: 2px;">
                      <div style="width: 120px; font-weight: 600;">Phone:</div>
                      <div style="font-weight: 500;">${safeString(customer?.phone)}</div>
                  </div>
                   <div style="display: flex; margin-bottom: 2px;">
                      <div style="width: 120px; font-weight: 600;">Address:</div>
                      <div style="font-weight: 500;">${safeString(customer?.address) || "—"}</div>
                   </div>
                  ${
                    !isMultiEvent
                      ? `
                  <div style="display: flex; margin-bottom: 2px;">
                      <div style="width: 120px; font-weight: 600;">Function Date:</div>
                      <div style="font-weight: 500;">${sortedDates.length > 0 && sortedDates[0] !== "no-date" ? esc(formatDate(sortedDates[0])) : "N/A"}</div>
                  </div>`
                      : ""
                  }
              </div>
          </div>

          <!-- BILL NO & DATE -->
          <div style="margin-bottom: 10px; font-size: 11px; line-height: 1.4; border-top: 1px dashed #ccc; padding-top: 6px;">
              <div><span style="font-weight: 700; width: 100px; display: inline-block;">${idLabel}</span> ${billNo}</div>
              <div><span style="font-weight: 500; width: 100px; display: inline-block;">Date:</span> ${formatDate(new Date().toISOString())}</div>
          </div>
          <!-- BILL SUMMARY BOX -->
          ${!hideBillDetails ? `
          <div style="border: 2px solid ${themeColor}; padding: 0;">
               <!-- Box Header -->
               <div style="text-align: center; padding: 5px; font-weight: 800; font-size: 12px; text-transform: uppercase; border-bottom: 1px solid ${themeColor}; background-color: ${isQuotation ? '#f5f3ff' : 'transparent'}; color: ${themeColor};">
                  ${documentTitle}
               </div>
               
               <!-- Table -->
               <table style="width: 100%; border-collapse: collapse;">
                    <colgroup>
                      <col style="width: 45%;">
                      <col style="width: 15%;">
                      <col style="width: 20%;">
                      <col style="width: 20%;">
                  </colgroup>
                  
                  <!-- Table Headers -->
                  <thead>
                      <tr style="background-color: ${isQuotation ? '#f5f3ff' : '#f9f9f9'}; border-bottom: 2px solid ${themeColor};">
                          <th style="padding: 8px 10px; text-align: left; font-size: 10px; font-weight: 800; text-transform: uppercase; color: ${themeColor};">Description / Event</th>
                          <th style="padding: 8px 10px; text-align: center; font-size: 10px; font-weight: 800; text-transform: uppercase; color: ${themeColor};">Plates</th>
                          <th style="padding: 8px 10px; text-align: center; font-size: 10px; font-weight: 800; text-transform: uppercase; color: ${themeColor};">Rate</th>
                          <th style="padding: 8px 10px; text-align: right; font-size: 10px; font-weight: 800; text-transform: uppercase; color: ${themeColor};">Total</th>
                      </tr>
                  </thead>
                  
                  <tbody>
                      ${summaryRowsHtml}
                      ${sareeRowsHtml ? `
                          <tr style="background-color: #f3f3f3;">
                              <td colspan="4" style="padding: 6px 10px; font-weight: 800; font-size: 10px; border-top: 2px solid ${themeColor}; border-bottom: 1px solid #000; text-transform: uppercase; color: ${themeColor};">
                                  Saree Items / Extras
                              </td>
                          </tr>
                          ${sareeRowsHtml}
                          <tr style="background-color: #fafafa;">
                              <td colspan="3" style="padding: 5px 10px; font-size: 11px; font-weight: 700; text-align: right;">Saree Subtotal:</td>
                              <td style="padding: 5px 10px; font-size: 11px; font-weight: 800; text-align: right;">${formatCurrency(sareeTotal)}</td>
                          </tr>
                      ` : ""}
                  </tbody>

               </table>

              <!-- TOTALS (Bottom of Box) -->
              <div style="border-top: 2px solid ${themeColor};">
                   <div style="display: flex; justify-content: space-between; padding: 4px 12px; font-size: 11px; font-weight: 700;">
                      <div>Transport Cost:</div>
                      <div>${order.transportCost && Number(order.transportCost) > 0 ? formatCurrency(Number(order.transportCost)) : "-"}</div>
                   </div>
                   <div style="display: flex; justify-content: space-between; padding: 4px 12px; font-size: 11px; font-weight: 700;">
                      <div>Water Bottles:</div>
                      <div>${order.waterBottlesCost && Number(order.waterBottlesCost) > 0 ? formatCurrency(Number(order.waterBottlesCost)) : "-"}</div>
                   </div>
                   ${order.serviceCost && Number(order.serviceCost) > 0 ? `
                   <div style="display: flex; justify-content: space-between; padding: 4px 12px; font-size: 11px; font-weight: 700;">
                      <div>Other Charges:</div>
                      <div>${formatCurrency(Number(order.serviceCost))}</div>
                   </div>` : ""}
                   <div style="display: flex; justify-content: space-between; padding: 4px 12px; font-size: 11px; font-weight: 700; color: #000;">
                      <div>Discount:</div>
                      <div>${order.discount && Number(order.discount) > 0 ? `-${formatCurrency(Number(order.discount))}` : "-"}</div>
                   </div>
                   <div style="display: flex; justify-content: space-between; padding: 4px 12px; font-size: 11px; font-weight: 700;">
                      <div>Advance Paid:</div>
                      <div>${formatCurrency(finalPaid)}</div>
                   </div>
                     <div style="display: flex; justify-content: space-between; padding: 6px 12px; font-size: 13px; font-weight: 800; border-top: 2px solid ${themeColor}; background-color: ${isQuotation ? '#f5f3ff' : '#f9f9f9'};">
                      <div>Estimated Total:</div>
                      <div style="color: ${themeColor};">${formatCurrency(finalTotal)}</div>
                     </div>
                   <div style="display: flex; justify-content: space-between; padding: 5px 12px; font-size: 12px; font-weight: 800; color: #000;">
                      <div>Balance Amount:</div>
                      <div>${formatCurrency(finalRemaining)}</div>
                   </div>
              </div>
          </div>
          ` : ""}

          ${
            billNote && !hideBillDetails
              ? `
          <div class="pdf-row" style="margin-top: 10px; border: 1px solid #ddd; background-color: #fafafa; border-radius: 6px; padding: 8px 10px; page-break-inside: avoid; break-inside: avoid;">
              <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; margin-bottom: 3px;">Note</div>
              <div style="font-size: 10px; line-height: 1.45; color: #333; white-space: pre-wrap;">${safeString(billNote)}</div>
          </div>
              `
              : ""
          }

          <!-- TERMS & CONDITIONS -->
          ${!hideBillDetails ? `
          <div class="pdf-row" style="margin-top: 15px; page-break-inside: avoid; break-inside: avoid;">
              <div style="font-weight: 700; font-size: 11px; text-align: center; text-transform: uppercase; margin-bottom: 6px;">TERMS & CONDITIONS</div>
              <div style="font-size: 9px; line-height: 1.4; color: #000;">
                  <div style="margin-bottom: 2px;">70% Advance Amount should be paid at the time of booking.</div>
                  <div style="margin-bottom: 2px;">The Remaining 30% will be paid after the function based on the party menu.</div>
                  <div style="margin-bottom: 2px;">Advance amount will not be refunded. (4) Childrens will be charged as same as adults.</div>
                  <div>Preparation of Seasonal/Revelantables veg food is sololy handled by Srivatsasa & Koundinya Caterers only.</div>
              </div>
          </div>
          ` : ""}

          <!-- SIGNATURES -->
          ${!hideBillDetails ? `
          <div class="pdf-row" style="margin-top: 5px; display: flex; justify-content: space-between; align-items: flex-end; page-break-inside: avoid; break-inside: avoid;">
              <div style="text-align: left; position: relative; width: 300px;">
                   <img src="${baseUrl}/images/billstamp.png" alt="Stamp" style="position: relative; top: 10px; left: -40px; width: 90%; height: auto; max-height: 90px; object-fit: contain; opacity: 0.9;" />
                  <div style="border-top: 1px dashed #999; width: 100%; margin-top: 3px;"></div>
                  <div style="font-size: 10px; font-weight: 600;">Authorized Signature</div>
              </div>
              <div style="text-align: right;">
                   <div style="border-top: 1px dashed #999; width: 180px; margin-bottom: 3px; margin-left: auto;"></div>
                  <div style="font-size: 10px; font-weight: 600;">Customer Signature</div>
              </div>
          </div>
          ` : ""}

          <!-- MENU DETAILS SECTION (Annex on a new page) -->
          ${menuDetailsHtml}

      </div>
    </body>
    </html>
  `;
}

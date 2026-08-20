import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Promotion, PromotionItem, DeliLabel, Claim, WastageReport } from '../types';

// Generate Promotion Labels PDF
export function generatePromotionLabelsPDF(
  promotion: Promotion,
  templateType: 'A4_SHEET' | 'A5' | 'SHELF_EDGE' | 'LARGE_PROMO' = 'SHELF_EDGE'
): jsPDF {
  const doc = new jsPDF({
    orientation: templateType === 'A5' || templateType === 'LARGE_PROMO' ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  if (templateType === 'A5' || templateType === 'LARGE_PROMO') {
    // Large promotional display
    promotion.items.forEach((item, index) => {
      if (index > 0) doc.addPage();

      // Red header box
      doc.setFillColor(220, 38, 38); // #dc2626
      doc.rect(10, 10, 277, 35, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(26);
      doc.text('MIESZKO SPECIAL PROMOTION', 148, 32, { align: 'center' });

      // Product Details
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(32);
      doc.text(item.productName, 148, 65, { align: 'center' });

      doc.setFontSize(18);
      doc.setFont('helvetica', 'normal');
      doc.text(`Brand: ${item.brand || 'Mieszko'}  |  Size: ${item.size || 'Each'}`, 148, 78, { align: 'center' });

      // Prices Box
      doc.setFillColor(254, 242, 242); // light red background
      doc.setDrawColor(220, 38, 38);
      doc.setLineWidth(1.5);
      doc.roundedRect(40, 90, 217, 75, 5, 5, 'FD');

      // Normal Price (Strikethrough)
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(22);
      doc.text(`WAS: £${item.normalPrice.toFixed(2)}`, 148, 110, { align: 'center' });
      doc.line(110, 107, 186, 107);

      // Promo Price
      doc.setTextColor(220, 38, 38);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(48);
      doc.text(`NOW: £${item.promotionPrice.toFixed(2)}`, 148, 140, { align: 'center' });

      // Saving Badge
      doc.setFillColor(22, 163, 74); // green
      doc.roundedRect(80, 148, 137, 14, 3, 3, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.text(`SAVE £${item.discountAmount.toFixed(2)} (${item.discountPercentage.toFixed(0)}% OFF)`, 148, 157, { align: 'center' });

      // Dates & Barcode Footer
      doc.setTextColor(71, 85, 105);
      doc.setFontSize(12);
      doc.setFont('helvetica', 'normal');
      const ufn = item.untilFurtherNotice || promotion.untilFurtherNotice;
      const periodText = ufn
          ? 'Until further notice'
          : `Valid From: ${item.startDate} To: ${item.endDate}`;
      doc.text(periodText, 148, 180, { align: 'center' });
      doc.text(`Barcode: ${item.barcode || 'N/A'} | Item Code: ${item.itemCode}`, 148, 190, { align: 'center' });
    });
  } else {
    // Shelf Edge Labels (A4 Grid: 3 columns x 7 rows = 21 labels per page)
    const labelWidth = 60;
    const labelHeight = 35;
    const marginX = 12;
    const marginY = 12;

    let itemsProcessed = 0;

    promotion.items.forEach((item) => {
      const qty = item.labelQuantity || 1;
      for (let q = 0; q < qty; q++) {
        if (itemsProcessed > 0 && itemsProcessed % 21 === 0) {
          doc.addPage();
        }

        const pageIndex = itemsProcessed % 21;
        const col = pageIndex % 3;
        const row = Math.floor(pageIndex / 3);

        const x = marginX + col * (labelWidth + 4);
        const y = marginY + row * (labelHeight + 4);

        // Label Outer Frame
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.3);
        doc.rect(x, y, labelWidth, labelHeight);

        // Header band
        doc.setFillColor(220, 38, 38);
        doc.rect(x, y, labelWidth, 6, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.text('PROMOTION OFFER', x + labelWidth / 2, y + 4.5, { align: 'center' });

        // Product Title
        doc.setTextColor(15, 23, 42);
        doc.setFontSize(8);
        const splitTitle = doc.splitTextToSize(item.productName, labelWidth - 4);
        doc.text(splitTitle.slice(0, 2), x + 2, y + 10);

        // Prices
        doc.setTextColor(100, 116, 139);
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text(`WAS: £${item.normalPrice.toFixed(2)}`, x + 2, y + 21);

        doc.setTextColor(220, 38, 38);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.text(`£${item.promotionPrice.toFixed(2)}`, x + labelWidth - 2, y + 23, { align: 'right' });

        // Footer details
        doc.setTextColor(100, 116, 139);
        doc.setFontSize(5.5);
        doc.setFont('helvetica', 'normal');
        const edgePeriod =
          item.untilFurtherNotice || promotion.untilFurtherNotice
            ? 'Until further notice'
            : `${item.startDate} - ${item.endDate}`;
        doc.text(edgePeriod, x + 2, y + 28);
        doc.text(`BC: ${item.barcode || item.itemCode}`, x + 2, y + 32);

        itemsProcessed++;
      }
    });
  }

  return doc;
}

// Generate Deli Label PDF
export function generateDeliLabelPDF(labelData: {
  productName: string;
  PLU: string;
  barcode: string;
  ingredients: string;
  allergens: string[];
  pricePerKg: number;
  weightKg: number;
  totalPrice: number;
  packedDate: string;
  useByDate: string;
  storageInstructions: string;
  storeName: string;
}): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, 100] // 80mm x 100mm sticker size
  });

  // Header Box
  doc.setFillColor(15, 23, 42); // dark navy
  doc.rect(0, 0, 80, 12, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('MIESZKO DELI COUNTER', 40, 8, { align: 'center' });

  // Product Name
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  const titleLines = doc.splitTextToSize(labelData.productName, 74);
  doc.text(titleLines.slice(0, 2), 4, 18);

  // PLU / Weight / Price Table Box
  doc.setDrawColor(203, 213, 225);
  doc.rect(4, 26, 72, 22);
  doc.line(4, 33, 76, 33);
  doc.line(28, 26, 28, 48);
  doc.line(52, 26, 52, 48);

  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 116, 139);
  doc.text('PRICE / KG', 16, 30, { align: 'center' });
  doc.text('NET WEIGHT', 40, 30, { align: 'center' });
  doc.text('TOTAL PRICE', 64, 30, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`£${labelData.pricePerKg.toFixed(2)}`, 16, 42, { align: 'center' });
  doc.text(`${labelData.weightKg.toFixed(3)} kg`, 40, 42, { align: 'center' });

  doc.setTextColor(220, 38, 38); // Red for total price
  doc.setFontSize(13);
  doc.text(`£${labelData.totalPrice.toFixed(2)}`, 64, 42, { align: 'center' });

  // Dates
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Packed Date: ${labelData.packedDate}`, 4, 53);
  doc.setFont('helvetica', 'bold');
  doc.text(`USE BY: ${labelData.useByDate}`, 44, 53);

  // Ingredients & Allergens
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.text('INGREDIENTS:', 4, 59);
  doc.setFont('helvetica', 'normal');
  const ingLines = doc.splitTextToSize(labelData.ingredients || 'Fresh deli produce', 72);
  doc.text(ingLines.slice(0, 3), 4, 63);

  if (labelData.allergens && labelData.allergens.length > 0) {
    doc.setTextColor(185, 28, 28); // Dark Red
    doc.setFont('helvetica', 'bold');
    doc.text(`ALLERGENS: ${labelData.allergens.join(', ')}`, 4, 75);
  }

  // Storage
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.text(`Storage: ${labelData.storageInstructions || 'Keep refrigerated below 5°C'}`, 4, 80);

  // Barcode & PLU line
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);
  doc.text(`PLU: ${labelData.PLU}  |  EAN: ${labelData.barcode || '501000' + labelData.PLU}`, 40, 92, { align: 'center' });

  return doc;
}

// Generate Supplier Claim PDF Document
export function generateClaimDocumentPDF(claim: Claim, supplierName: string, storeName: string): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  // Header Banner
  doc.setFillColor(30, 41, 59); // slate 800
  doc.rect(0, 0, 210, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('MIESZKO RETAIL HEAD OFFICE', 14, 16);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text('FORMAL SUPPLIER CLAIM DOCUMENT', 14, 24);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`CLAIM #: ${claim.claimNumber}`, 196, 18, { align: 'right' });

  // Claim Meta Grid
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.rect(14, 38, 182, 34, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');

  doc.text(`Supplier: ${supplierName}`, 18, 46);
  doc.text(`Store Location: ${storeName}`, 18, 54);
  doc.text(`Invoice Number: ${claim.invoiceNumber || 'N/A'}`, 18, 62);

  doc.text(`Claim Date: ${claim.claimDate}`, 115, 46);
  doc.text(`Invoice Date: ${claim.invoiceDate || 'N/A'}`, 115, 54);
  doc.text(`Delivery Date: ${claim.deliveryDate || 'N/A'}`, 115, 62);

  // Description / Reason note
  if (claim.description) {
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(71, 85, 105);
    doc.text(`Note: ${claim.description}`, 18, 68);
  }

  // Claim Items Table
  const tableData = claim.items.map((item, idx) => [
    (idx + 1).toString(),
    item.itemCode || 'N/A',
    item.barcode || 'N/A',
    item.description,
    item.orderedQty?.toString() || '0',
    item.deliveredQty?.toString() || '0',
    item.claimQuantity.toString(),
    `£${item.unitCost.toFixed(2)}`,
    `£${item.claimValue.toFixed(2)}`,
    item.reason || 'Discrepancy'
  ]);

  autoTable(doc, {
    startY: 76,
    head: [['#', 'Code', 'Barcode', 'Description', 'Ord', 'Del', 'Claim Qty', 'Unit Cost', 'Claim Value', 'Reason']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontSize: 8.5,
      fontStyle: 'bold'
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [30, 41, 59]
    },
    columnStyles: {
      0: { cellWidth: 8 },
      1: { cellWidth: 18 },
      2: { cellWidth: 24 },
      3: { cellWidth: 42 },
      4: { cellWidth: 12, halign: 'center' },
      5: { cellWidth: 12, halign: 'center' },
      6: { cellWidth: 16, halign: 'center' },
      7: { cellWidth: 18, halign: 'right' },
      8: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
      9: { cellWidth: 22 }
    }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 10;

  // Total Claim Box
  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(239, 68, 68);
  doc.rect(120, finalY, 76, 20, 'FD');

  doc.setTextColor(185, 28, 28);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL CLAIM VALUE:', 124, finalY + 8);
  doc.setFontSize(16);
  doc.text(`£${claim.totalClaimValue.toFixed(2)}`, 192, finalY + 15, { align: 'right' });

  // Signature Block
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Authorized Head Office Signature: _______________________', 14, finalY + 28);
  doc.text(`Generated by: ${claim.createdBy || 'Head Office'} on ${new Date().toLocaleDateString()}`, 14, finalY + 34);

  return doc;
}

// Generate Weekly Wastage Report PDF
export function generateWastageReportPDF(report: WastageReport): jsPDF {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  // Header
  doc.setFillColor(3, 105, 161); // sky 700
  doc.rect(0, 0, 297, 25, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('MIESZKO HEAD OFFICE - CONSOLIDATED WEEKLY WASTAGE REPORT', 14, 16);

  doc.setFontSize(10);
  doc.text(`Week: ${report.week}`, 280, 16, { align: 'right' });

  // Summary Cards
  doc.setFillColor(241, 245, 249);
  doc.rect(14, 30, 269, 20, 'F');

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(`TOTAL RETAIL SALES: £${report.totalSales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`, 20, 42);
  doc.text(`TOTAL WASTAGE: £${report.totalWastage.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`, 100, 42);

  const wastageColor = report.wastagePercent > 3 ? [220, 38, 38] : [22, 163, 74];
  doc.setTextColor(wastageColor[0], wastageColor[1], wastageColor[2]);
  doc.text(`WASTAGE %: ${report.wastagePercent.toFixed(2)}%`, 180, 42);
  doc.setTextColor(15, 23, 42);
  doc.text(`RTC TOTAL: £${report.rtcTotal.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`, 240, 42);

  // Store Results Table
  const tableData = report.storeResults.map((r) => [
    `Rank ${r.rank}`,
    r.storeName,
    `£${r.sales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`,
    `£${r.wastage.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`,
    `${r.wastagePercent.toFixed(2)}%`,
    `£${r.rtcRetail.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`,
    `£${r.deliSales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`,
    `£${r.freshFoodSales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`
  ]);

  autoTable(doc, {
    startY: 55,
    head: [['Rank', 'Store Name', 'Sales £', 'Wastage £', 'Wastage %', 'RTC £', 'Deli Sales £', 'Fresh Sales £']],
    body: tableData,
    theme: 'striped',
    headStyles: {
      fillColor: [3, 105, 161],
      textColor: [255, 255, 255],
      fontSize: 9,
      fontStyle: 'bold'
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 41, 59]
    }
  });

  return doc;
}

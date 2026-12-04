import ExcelJS from 'exceljs';
import fs from 'fs';
import { resolveUploadPath } from './imagePath.js';
import { isHeadingRow, isSubheadingRow, withCategorySections } from './boqSections.js';

const formatNum = (n) => Math.round((Number(n) || 0) * 100) / 100;

const thin = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' },
};

const fillSolid = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

function dateStr(boq) {
  const d = boq.billDate ? new Date(boq.billDate) : new Date();
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

function safeSheetName(name, used) {
  let base = String(name || 'Sheet')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28) || 'Sheet';
  let out = base;
  let i = 2;
  while (used.has(out.toLowerCase())) {
    out = `${base.slice(0, 26)} ${i++}`;
  }
  used.add(out.toLowerCase());
  return out;
}

/** Group BOQ rows into heading blocks (for Summary + per-heading sheets). */
function groupByHeadings(rawItems = []) {
  const items = withCategorySections(rawItems);
  const groups = [];
  let current = null;

  const ensureGroup = (title = 'Works') => {
    if (current) return;
    current = { title, heading: null, blocks: [], amount: 0 };
    groups.push(current);
  };

  const pushItem = (item) => {
    ensureGroup();
    let last = current.blocks[current.blocks.length - 1];
    if (!last || (last.type !== 'subheading' && last.type !== 'items')) {
      last = { type: 'items', title: '', items: [] };
      current.blocks.push(last);
    }
    last.items.push(item);
    current.amount += Number(item.amount || 0);
  };

  for (const item of items) {
    if (isSubheadingRow(item)) {
      ensureGroup();
      current.blocks.push({
        type: 'subheading',
        title: item.specification || item.categoryLabel || 'Sub heading',
        items: [],
      });
      continue;
    }

    if (isHeadingRow(item) || item.isSectionHeader) {
      current = {
        title: item.specification || item.categoryLabel || 'Works',
        heading: item,
        blocks: [],
        amount: 0,
      };
      groups.push(current);
      continue;
    }

    pushItem(item);
  }

  return groups.filter((g) => g.blocks.some((b) => (b.items || []).length) || g.heading);
}

function writeCompanyHeader(ws, boq, { proposalTitle, locationLabel }) {
  ws.mergeCells('A1:I1');
  ws.getCell('A1').value = proposalTitle || ' Proposal Quote - Final Revision';
  ws.getCell('A1').font = { bold: true, size: 14 };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 22;

  ws.mergeCells('F2:I2');
  ws.getCell('F2').value = 'Orange Interior';
  ws.getCell('F2').font = { bold: true, size: 12, color: { argb: 'FFE85D04' } };
  ws.getCell('F2').alignment = { horizontal: 'right' };

  ws.mergeCells('F3:I3');
  ws.getCell('F3').value = 'Guindy, Chennai.';
  ws.getCell('F3').alignment = { horizontal: 'right' };

  ws.mergeCells('F4:I4');
  ws.getCell('F4').value = 'sales@orangeinterior.in';
  ws.getCell('F4').alignment = { horizontal: 'right' };

  ws.mergeCells('F5:I5');
  ws.getCell('F5').value = '91-9003208146 / 91-984048513';
  ws.getCell('F5').alignment = { horizontal: 'right' };

  ws.mergeCells('A6:B6');
  ws.getCell('A6').value = `Client Name : ${boq.clientName || ''}`;
  ws.getCell('A6').font = { bold: true };

  ws.mergeCells('F6:I6');
  ws.getCell('F6').value = 'GST No - 33DHUPS1600A1ZN';
  ws.getCell('F6').alignment = { horizontal: 'right' };

  ws.mergeCells('B7:C7');
  ws.getCell('B7').value = locationLabel || boq.location || 'Office Interiors';
  ws.getCell('B7').font = { italic: true };

  ws.mergeCells('F7:I7');
  ws.getCell('F7').value = `Date - ${dateStr(boq)}`;
  ws.getCell('F7').alignment = { horizontal: 'right' };
}

function writeColumnHeader(ws, rowNumber = 8) {
  const headers = ['S.no', 'Specification of work', 'Brand', 'Unit', 'Nos', 'Qty', 'Rate', 'Total amount', 'Remarks'];
  const row = ws.getRow(rowNumber);
  headers.forEach((h, i) => {
    const cell = row.getCell(i + 1);
    cell.value = h;
    cell.font = { bold: true, size: 10 };
    cell.fill = fillSolid('FFCFE2F3');
    cell.border = thin;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  row.height = 20;
}

function writeMergedBanner(ws, rowNumber, text, fillArgb, center = true) {
  ws.mergeCells(rowNumber, 1, rowNumber, 9);
  const cell = ws.getRow(rowNumber).getCell(1);
  cell.value = text;
  cell.font = { bold: true, size: 10 };
  cell.fill = fillSolid(fillArgb);
  cell.alignment = { horizontal: center ? 'center' : 'left', vertical: 'middle' };
  for (let c = 1; c <= 9; c++) {
    ws.getRow(rowNumber).getCell(c).border = thin;
    ws.getRow(rowNumber).getCell(c).fill = fillSolid(fillArgb);
  }
  ws.getRow(rowNumber).height = 18;
}

function writeItemRow(ws, rowNumber, values, { imagePath, workbook } = {}) {
  const row = ws.getRow(rowNumber);
  values.forEach((v, i) => {
    const cell = row.getCell(i + 1);
    cell.value = v;
    cell.border = thin;
    cell.alignment = {
      wrapText: true,
      vertical: 'middle',
      horizontal: [0, 3, 4].includes(i) ? 'center' : [5, 6, 7].includes(i) ? 'right' : 'left',
    };
  });
  row.height = imagePath ? 48 : 20;

  if (imagePath && workbook) {
    try {
      const ext = imagePath.split('.').pop()?.toLowerCase();
      const type = ext === 'png' ? 'png' : ext === 'gif' ? 'gif' : 'jpeg';
      const imageId = workbook.addImage({
        buffer: fs.readFileSync(imagePath),
        extension: type,
      });
      ws.addImage(imageId, {
        tl: { col: 1.02, row: rowNumber - 1 + 0.1 },
        ext: { width: 40, height: 40 },
        editAs: 'oneCell',
      });
    } catch {
      // skip image
    }
  }
}

function setDetailColumns(ws) {
  ws.columns = [
    { width: 8 },
    { width: 52 },
    { width: 22 },
    { width: 8 },
    { width: 8 },
    { width: 10 },
    { width: 12 },
    { width: 14 },
    { width: 16 },
  ];
}

function writeDetailSheet(wb, boq, group, sheetName) {
  const ws = wb.addWorksheet(sheetName);
  setDetailColumns(ws);
  writeCompanyHeader(ws, boq, {
    proposalTitle: ' Proposal Quote - Rev  001',
    locationLabel: group.title || boq.location || 'Office Interiors Works',
  });
  writeColumnHeader(ws, 8);

  let r = 9;
  writeMergedBanner(ws, r++, group.title, 'FF9DC3E6', true);

  let letter = 0;
  let sl = 0;
  let sheetTotal = 0;

  for (const block of group.blocks) {
    if (block.type === 'subheading') {
      const label = `${String.fromCharCode(65 + (letter % 26))}. ${block.title}`;
      letter += 1;
      writeMergedBanner(ws, r++, label, 'FFC5DDF0', true);
      sl = 0;
    }

    for (const item of block.items) {
      sl += 1;
      sheetTotal += Number(item.amount || 0);
      const imgPath = resolveUploadPath(item.image);
      writeItemRow(
        ws,
        r++,
        [
          sl,
          item.specification || '',
          item.brand || '',
          item.unit || '',
          item.nos ?? 1,
          formatNum(item.qty),
          formatNum(item.rate),
          formatNum(item.amount),
          item.remarks || '',
        ],
        { imagePath: imgPath, workbook: wb }
      );
    }
  }

  // Sheet total
  r += 1;
  ws.mergeCells(r, 6, r, 7);
  ws.getRow(r).getCell(6).value = 'Total';
  ws.getRow(r).getCell(6).font = { bold: true };
  ws.getRow(r).getCell(6).alignment = { horizontal: 'right' };
  ws.getRow(r).getCell(8).value = formatNum(sheetTotal);
  ws.getRow(r).getCell(8).font = { bold: true };
  ws.getRow(r).getCell(8).fill = fillSolid('FFB8D4E8');
  for (let c = 6; c <= 8; c++) ws.getRow(r).getCell(c).border = thin;

  return formatNum(group.amount || sheetTotal);
}

function writeSummarySheet(wb, boq, groups, totals) {
  const ws = wb.addWorksheet('Summary', { properties: { tabColor: { argb: 'FFE85D04' } } });
  setDetailColumns(ws);
  writeCompanyHeader(ws, boq, {
    proposalTitle: ' Proposal Quote - Final Revision',
    locationLabel: boq.location || 'Office Interiors',
  });

  // Summary column headers (spec + amount + remarks) like sample
  const headerRow = 8;
  ws.mergeCells(headerRow, 2, headerRow, 6);
  const headers = [
    ['S.no', 1],
    ['Specification of work', 2],
    ['Total amount', 7],
    ['Remarks', 8],
  ];
  headers.forEach(([label, col]) => {
    const cell = ws.getRow(headerRow).getCell(col);
    cell.value = label;
    cell.font = { bold: true, size: 10 };
    cell.fill = fillSolid('FFCFE2F3');
    cell.border = thin;
    cell.alignment = { horizontal: 'center' };
  });
  for (let c = 3; c <= 6; c++) {
    ws.getRow(headerRow).getCell(c).fill = fillSolid('FFCFE2F3');
    ws.getRow(headerRow).getCell(c).border = thin;
  }
  ws.getRow(headerRow).getCell(9).fill = fillSolid('FFCFE2F3');
  ws.getRow(headerRow).getCell(9).border = thin;

  writeMergedBanner(ws, 9, 'Summary', 'FF9DC3E6', true);

  let r = 10;
  groups.forEach((g, i) => {
    ws.mergeCells(r, 2, r, 6);
    ws.getRow(r).getCell(1).value = i + 1;
    ws.getRow(r).getCell(1).alignment = { horizontal: 'center' };
    ws.getRow(r).getCell(2).value = g.title;
    ws.getRow(r).getCell(7).value = formatNum(g.amount);
    ws.getRow(r).getCell(7).alignment = { horizontal: 'right' };
    ws.getRow(r).getCell(8).value = '';
    for (let c = 1; c <= 9; c++) ws.getRow(r).getCell(c).border = thin;
    r += 1;
  });

  const addSummaryTotal = (label, value, fill) => {
    ws.mergeCells(r, 1, r, 6);
    ws.getRow(r).getCell(1).value = label;
    ws.getRow(r).getCell(1).font = { bold: true };
    ws.getRow(r).getCell(1).alignment = { horizontal: 'right' };
    ws.getRow(r).getCell(7).value = value === '' || value == null ? '' : formatNum(value);
    ws.getRow(r).getCell(7).font = { bold: true };
    ws.getRow(r).getCell(7).alignment = { horizontal: 'right' };
    for (let c = 1; c <= 9; c++) {
      ws.getRow(r).getCell(c).border = thin;
      if (fill) ws.getRow(r).getCell(c).fill = fillSolid(fill);
    }
    r += 1;
  };

  addSummaryTotal('Sub Total', totals.subtotal);
  if (totals.discount) addSummaryTotal('Discount', totals.discount);
  addSummaryTotal('Grand Total without GST', totals.base, 'FFB8D4E8');
  if (totals.applyGst) {
    addSummaryTotal(`GST ${totals.gstPercent}%`, totals.gstAmount);
    addSummaryTotal('Grand Total with GST', totals.grandTotal, 'FFB8D4E8');
  } else {
    ws.mergeCells(r, 1, r, 9);
    ws.getRow(r).getCell(1).value = 'GST Not Applied';
    ws.getRow(r).getCell(1).font = { bold: true, color: { argb: 'FFC1121F' } };
    ws.getRow(r).getCell(1).fill = fillSolid('FFB8D4E8');
    ws.getRow(r).getCell(1).alignment = { horizontal: 'center' };
    r += 1;
  }

  r += 1;
  ws.getRow(r).getCell(1).value = 'Notes';
  ws.getRow(r).getCell(1).font = { bold: true };
  r += 1;
  (boq.notes || []).forEach((n, i) => {
    ws.mergeCells(r, 2, r, 5);
    ws.getRow(r).getCell(2).value = `${i + 1}. ${n}`;
    if (i === 3) {
      ws.getRow(r).getCell(2).font = { color: { argb: 'FFC1121F' }, bold: true };
      ws.getRow(r).getCell(2).fill = fillSolid('FFFADBD8');
    }
    r += 1;
  });

  r += 1;
  ws.getRow(r).getCell(1).value = 'Payment';
  ws.getRow(r).getCell(1).font = { bold: true };
  const payStart = r + 1;
  (boq.paymentTerms || []).forEach((n, i) => {
    ws.mergeCells(payStart + i, 2, payStart + i, 5);
    ws.getRow(payStart + i).getCell(2).value = `${i + 1}. ${n}`;
  });
  ws.mergeCells(payStart, 6, payStart, 9);
  ws.getRow(payStart).getCell(6).value = 'For Orange Interior';
  ws.getRow(payStart).getCell(6).font = { bold: true };
  ws.getRow(payStart).getCell(6).alignment = { horizontal: 'right' };
  const propRow = payStart + Math.max((boq.paymentTerms || []).length - 1, 2);
  ws.mergeCells(propRow, 6, propRow, 9);
  ws.getRow(propRow).getCell(6).value = 'Proprietor';
  ws.getRow(propRow).getCell(6).alignment = { horizontal: 'right' };
}

export async function buildBoqExcel(boq, res) {
  const wb = new ExcelJS.Workbook();
  const groups = groupByHeadings(boq.items || []);

  const applyGst = boq.applyGst === true || boq.gstExtra === true;
  const gstPercent = Number(boq.gstPercent) || 18;
  const subtotal = Number(boq.subtotal) || groups.reduce((s, g) => s + Number(g.amount || 0), 0);
  const discount = Number(boq.discount) || 0;
  const base = Number(boq.totalWithoutGst) || Math.max(0, subtotal - discount);
  const gstAmount = applyGst ? Number(boq.gstAmount) || (base * gstPercent) / 100 : 0;
  const grandTotal = applyGst ? Number(boq.grandTotal) || base + gstAmount : base;

  writeSummarySheet(wb, boq, groups, {
    subtotal,
    discount,
    base,
    applyGst,
    gstPercent,
    gstAmount,
    grandTotal,
  });

  const usedNames = new Set(['summary']);
  for (const group of groups) {
    const name = safeSheetName(group.title, usedNames);
    writeDetailSheet(wb, boq, group, name);
  }

  // If no headings at all, still export a single BOQ detail sheet
  if (!groups.length) {
    writeDetailSheet(
      wb,
      boq,
      {
        title: boq.title || 'BOQ',
        blocks: [{ type: 'items', title: '', items: (boq.items || []).filter((i) => !i.isSectionHeader) }],
        amount: subtotal,
      },
      'BOQ Detail'
    );
  }

  const fileName = `${(boq.clientName || 'BOQ').replace(/[^\w\s-]/g, '').trim() || 'BOQ'} Interior Works Costing_${dateStr(boq)}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  await wb.xlsx.write(res);
  res.end();
}

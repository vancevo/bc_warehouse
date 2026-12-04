import ExcelJS from 'exceljs';
import { formatVietnameseDate } from './date';
import type { Kit } from './types';

export const KIT_RECIPE_EXCEL_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const headers = ['Mã KIT', 'Tên KIT', 'Mã vật tư', 'Tên vật tư', 'ĐVT', 'Số lượng mỗi bộ'];
const minimumWidths = [12, 17, 14, 23, 10, 20];
const maximumWidths = [16, 38, 20, 52, 20, 24];
const darkBlue = 'FF233B50';
const lightBlue = 'FFEAF2F8';
const font = { name: 'Helvetica Neue', size: 10 };

export function kitRecipeExcelFilename(kit: Pick<Kit, 'code' | 'name'>, date = new Date()) {
  const day = formatVietnameseDate(date).replace(/\//g, '-');
  const kitName = `${kit.code} - ${kit.name}`
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140)
    .replace(/[. ]+$/, '');
  return `${day} - ${kitName}.xlsx`;
}

function wrappedLineCount(value: string, width: number) {
  return value.split(/\r?\n/).reduce((total, line) => {
    let count = 1;
    let used = 0;
    for (const word of line.split(/\s+/)) {
      if (used && used + 1 + word.length > width) {
        count++;
        used = 0;
      }
      if (used) used++;
      used += word.length;
      if (used > width) {
        const extra = Math.ceil(used / width) - 1;
        count += extra;
        used -= extra * width;
      }
    }
    return total + count;
  }, 0);
}

export function buildKitRecipeWorkbook(kit: Kit) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Định mức KIT', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 5, showGridLines: false }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.25, right: 0.25, top: 0.25, bottom: 0.25, header: 0, footer: 0 },
      printTitlesRow: '1:5',
      printArea: `B2:G${5 + kit.items.length}`,
    },
  });
  const data = kit.items.map(({ material, quantity }) => [
    kit.code, kit.name, material.code, material.name, material.unit, Number(quantity),
  ]);
  const widths = headers.map((header, index) => {
    const longest = data.reduce((length, row) => Math.max(
      length, ...String(row[index]).split(/\r?\n/).map((line) => line.length),
    ), header.length);
    return Math.min(maximumWidths[index], Math.max(minimumWidths[index], Math.ceil(longest * 1.08) + 3));
  });
  sheet.columns = [{ width: 2.83 }, ...widths.map((width) => ({ width }))];

  sheet.getCell('B2').value = `Định mức ${kit.code} - ${kit.name}`;
  sheet.getCell('B2').font = { ...font, size: 14, bold: true, color: { argb: darkBlue } };
  sheet.getRow(2).height = 22;
  widths.forEach((_, index) => {
    sheet.getRow(2).getCell(index + 2).border = { bottom: { style: 'thin', color: { argb: 'FF336B87' } } };
  });
  sheet.getCell('B3').value = sheet.name;
  sheet.getCell('B3').font = { ...font, color: { argb: darkBlue } };
  sheet.getRow(4).height = 6;

  const header = sheet.getRow(5);
  header.height = 19;
  headers.forEach((label, index) => {
    const cell = header.getCell(index + 2);
    cell.value = label;
    cell.font = { ...font, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: darkBlue } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    if (index < headers.length - 1) {
      cell.border = { right: { style: 'thin', color: { argb: 'FFFFFFFF' } } };
    }
  });

  data.forEach((values, rowIndex) => {
    const row = sheet.getRow(rowIndex + 6);
    let lines = 1;
    values.forEach((value, columnIndex) => {
      const cell = row.getCell(columnIndex + 2);
      const isNumber = typeof value === 'number';
      cell.value = value;
      cell.font = { ...font, color: { argb: darkBlue } };
      cell.alignment = { vertical: 'middle', horizontal: isNumber ? 'right' : 'left', wrapText: !isNumber };
      if (isNumber) cell.numFmt = Number.isInteger(value) ? '#,##0' : '#,##0.###';
      else lines = Math.max(lines, wrappedLineCount(value, Math.max(5, Math.floor(widths[columnIndex] / 1.08) - 2)));
      if (rowIndex % 2 === 0) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: lightBlue } };
      }
    });
    row.height = 14 * lines;
  });

  return workbook;
}

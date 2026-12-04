import type { Kit } from './types';

export function formatKitRecipeCsv(kit: Kit) {
  const spreadsheetText = (value: string) => /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  const rows = [
    ['Mã KIT', 'Tên KIT', 'Mã vật tư', 'Tên vật tư', 'ĐVT', 'Số lượng mỗi bộ'],
    ...kit.items.map(({ material, quantity }) => [
      ...[kit.code, kit.name, material.code, material.name, material.unit].map(spreadsheetText),
      String(quantity),
    ]),
  ];
  return `\uFEFF${rows.map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(',')).join('\n')}`;
}

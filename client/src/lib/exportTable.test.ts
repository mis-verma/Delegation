import { describe, expect, it } from 'vitest';
import { csvCell, stackSheets, workbookBlob, type ReportSheet } from './exportTable';

describe('csvCell', () => {
  it.each(['=HYPERLINK("http://x","click")', '+1+1', '-2+3', '@SUM(A1)', '\tcmd'])('opens %s as plain text, not a formula', (text) => {
    expect(csvCell(text).replace(/^"|"$/g, '').startsWith("'")).toBe(true);
  });

  it('leaves numbers alone, negative ones and numeric text included', () => {
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell(42)).toBe('42');
    expect(csvCell('-12%')).toBe('-12%');
    expect(csvCell('+3.5')).toBe('+3.5');
  });

  it('leaves ordinary text alone and still quotes commas', () => {
    expect(csvCell('Shutter Opening')).toBe('Shutter Opening');
    expect(csvCell('MG Road, Pune')).toBe('"MG Road, Pune"');
    expect(csvCell(null)).toBe('');
  });
});

describe('report files', () => {
  const textOf = async (sheets: ReportSheet[]) => new TextDecoder().decode(await workbookBlob(sheets).arrayBuffer());

  it('writes one tab per sheet, with safe and different names', async () => {
    const file = await textOf([{ name: 'A/B', rows: [['x', 'y']] }, { name: 'a b', rows: [['x', 'y']] }]);
    expect(file).toContain('<sheet name="A B" sheetId="1" r:id="rId1"/><sheet name="a b (2)" sheetId="2" r:id="rId2"/>');
    expect(file).toContain('xl/worksheets/sheet2.xml');
    expect(file).toContain('Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles"');
  });

  it('keeps the first column in view only when asked', async () => {
    const rows = [['Name', 'Due'], ['Asha', 3]];
    expect(await textOf([{ name: 'S', rows, freezeFirstColumn: true }])).toContain('<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>');
    expect(await textOf([{ name: 'S', rows }])).toContain('<pane ySplit="1" topLeftCell="A2"');
  });

  it('stacks the sheets under their names for CSV', () => {
    expect(stackSheets([{ name: 'One', rows: [['a']] }, { name: 'Two', rows: [['b']] }])).toEqual([['One'], ['a'], [], ['Two'], ['b']]);
  });
});

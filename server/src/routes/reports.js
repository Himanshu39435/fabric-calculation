import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import * as v from '../lib/validate.js';
import { listIssues, summary } from '../lib/queries.js';

const router = Router();
router.use(requireRole('owner'));

const COLUMNS = [
  { header: 'Date', key: 'issue_date', width: 12, pdf: 62 },
  { header: 'Employee', key: 'employee_name', width: 22, pdf: 100 },
  { header: 'Design', key: 'design_name', width: 22, pdf: 100 },
  { header: 'Fabric (m)', key: 'meters', width: 12, pdf: 55 },
  { header: 'Target', key: 'target_pcs', width: 10, pdf: 42 },
  { header: 'Completed', key: 'completed_pcs', width: 12, pdf: 55 },
  { header: 'Pending', key: 'pending_pcs', width: 10, pdf: 45 },
  { header: 'Leftover (m)', key: 'leftover_meters', width: 14, pdf: 60 },
  { header: 'Size-wise (done/target)', key: 'sizes', width: 60, pdf: 250 },
];

async function data(req) {
  const f = v.parse(v.filters, req.query);
  const [list, sum] = await Promise.all([listIssues(req.user, f, { all: true }), summary(req.user, f)]);
  if (list.total > list.rows.length) {
    throw new HttpError(400, 'Too many rows (limit 5000). Choose a shorter date range.');
  }
  const rows = list.rows.map((r) => ({
    ...r, sizes: r.items.map((i) => `${i.size}: ${i.completed_pcs}/${i.target_pcs}`).join(', '),
  }));
  const label = `From ${f.from || 'start'} to ${f.to || 'today'}`;
  const t = sum.totals;
  const totals = `Fabric ${t.meters} m | Target ${t.target} | Completed ${t.completed} | Pending ${t.pending} | Leftover ${t.leftover} m`;
  return { rows, label, totals };
}

router.get('/excel', async (req, res) => {
  const { rows, label, totals } = await data(req);
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Fabric Report', { views: [{ state: 'frozen', ySplit: 4 }] });
  sheet.columns = COLUMNS.map(({ key, width }) => ({ key, width }));
  sheet.addRow(['Pant Fabric Calculator - Fabric Report']).font = { bold: true, size: 14 };
  sheet.addRow([label]);
  sheet.addRow([totals]);
  const head = sheet.addRow(COLUMNS.map((c) => c.header));
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4338CA' } }; });
  // Text that starts like a formula is prefixed so spreadsheet apps never execute it.
  const safe = (x) => (typeof x === 'string' && /^[=+\-@]/.test(x) ? `'${x}` : x);
  rows.forEach((r) => sheet.addRow(COLUMNS.map((c) => safe(r[c.key]))));
  res.attachment('fabric-report.xlsx');
  await book.xlsx.write(res);
  res.end();
});

router.get('/pdf', async (req, res) => {
  const { rows, label, totals } = await data(req);
  const { default: PDFDocument } = await import('pdfkit');
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 30 });
  res.attachment('fabric-report.pdf');
  doc.pipe(res);
  doc.font('Helvetica-Bold').fontSize(16).text('Pant Fabric Calculator - Fabric Report');
  doc.font('Helvetica').fontSize(10).text(label).text(totals).moveDown();

  let y = doc.y;
  const line = (values, bold) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    const height = Math.max(...values.map((t, i) => doc.heightOfString(t, { width: COLUMNS[i].pdf - 6 }))) + 8;
    if (y + height > doc.page.height - 30) {
      doc.addPage();
      y = 30;
      if (!bold) { line(COLUMNS.map((c) => c.header), true); doc.font('Helvetica'); }
    }
    let x = 30;
    values.forEach((t, i) => { doc.text(t, x + 3, y + 4, { width: COLUMNS[i].pdf - 6 }); x += COLUMNS[i].pdf; });
    y += height;
    doc.moveTo(30, y).lineTo(x, y).strokeColor('#cccccc').stroke();
  };
  line(COLUMNS.map((c) => c.header), true);
  rows.forEach((r) => line(COLUMNS.map((c) => String(r[c.key])), false));
  if (!rows.length) doc.text('No records for the selected filters.', 33, y + 8);
  doc.end();
});

export default router;

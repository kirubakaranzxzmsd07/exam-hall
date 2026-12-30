// The Excel package is loaded only when it is used.
import { sum } from '../api';
import { rankList, resultText } from './rank';

const OPTIONS = { fontFamily: 'Calibri', fontSize: 11, worker: false };

const headRow = (names) => names.map((value) => ({ value, fontWeight: 'bold', backgroundColor: '#fde4ed' }));

export async function downloadResult(test) {
  const { default: writeExcel } = await import('write-excel-file/browser');
  const fields = test.fields.split(/\s*,\s*/).filter(Boolean);
  const head = [
    'Rank',
    'Exam ID',
    ...fields,
    ...(test.sections.length > 1 ? test.sections.map((s) => `${s.title} (${s.marks})`) : []),
    `Total (${sum(test.sections, 'marks')})`,
    'Result',
    'How it ended',
  ];
  const rows = rankList(test.candidates).map((c) => [
    c.rank,
    c.exam_id,
    ...fields.map((f) => c.details[f]),
    ...(test.sections.length > 1 ? test.sections.map((s) => c.result?.marks[s.id]) : []),
    c.result?.total,
    resultText(c),
    c.reason,
  ]);
  // every column is as wide as its longest value
  const table = [head, ...rows];
  const columns = head.map((_, i) => ({ width: Math.max(...table.map((row) => String(row[i] ?? '').length)) + 3 }));
  const name = test.title.replace(/[\\/:*?"<>|]/g, ' ');
  await writeExcel([headRow(head), ...rows], { columns, stickyRowsCount: 1 }, OPTIONS).toFile(`Result ${name}.xlsx`);
}

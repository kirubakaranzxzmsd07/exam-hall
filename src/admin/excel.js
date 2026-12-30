// The Excel packages are loaded only when they are used, so the candidate page stays small.
import { sum } from '../api';
import { rankList, resultText } from './rank';

const HEAD = ['Section', 'Question', 'A', 'B', 'C', 'D', 'E', 'F', 'Correct answer', 'Marks', 'Cut for wrong'];
const WIDTHS = [18, 60, 16, 16, 16, 16, 16, 16, 18, 10, 14].map((width) => ({ width }));

const OPTIONS = { fontFamily: 'Calibri', fontSize: 11, worker: false };

const headRow = (names) => names.map((value) => ({ value, fontWeight: 'bold', backgroundColor: '#fde4ed' }));

// text cells, so Excel does not change 1/2 to a date or 25% to 0.25
const textRow = (values) =>
  HEAD.map((_, i) => ({ value: values[i] || undefined, type: String, format: '@', wrap: true }));

export async function downloadSample(sections) {
  const { default: writeExcel } = await import('write-excel-file/browser');
  const section = sections[0].title;
  const examples = [
    [
      section,
      'If 6 men build a wall in 12 days, how many days will 9 men take?',
      '6 days',
      '8 days',
      '9 days',
      '18 days',
      '',
      '',
      'B',
      '1',
      '0.25',
    ],
    [section, 'Which of these are prime numbers?', '21', '23', '29', '33', '', '', 'B, C', '2', '0.5'],
    [section, 'The sum of two odd numbers is always even.', 'True', 'False', '', '', '', '', 'A', '1', '0'],
    [section, 'What is 15% of 8,000?', '', '', '', '', '', '', '1200', '2', '0'],
  ];
  const help = [
    'Fill your questions in the first sheet, one question in each row.',
    `Section must be one of these: ${sections.map((s) => s.title).join(', ')}. Empty means ${section}.`,
    'Correct answer: type the letter of the correct option. For many correct options type B, C.',
    'For a typed answer keep A to F empty and type the answer.',
    'Marks empty means 1. Cut for wrong empty means 0.',
  ];
  await writeExcel(
    [
      {
        sheet: 'Questions',
        data: [headRow(HEAD), ...Array(70).fill(textRow([]))],
        columns: WIDTHS,
        stickyRowsCount: 1,
      },
      {
        sheet: 'Examples',
        data: [headRow(HEAD), ...examples.map(textRow), [], ...help.map((line) => [line])],
        columns: WIDTHS,
      },
    ],
    OPTIONS,
  ).toFile('Question sample.xlsx');
}

function toText(value) {
  if (value instanceof Date)
    throw new Error('Excel changed a value to a date. Copy your rows into the sample file and type it again');
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  return String(value ?? '').trim();
}

function readRow(row, sections) {
  const [sectionName, question, a, b, c, d, e, f, correct, marks, minus] = HEAD.map((_, i) => toText(row[i]));
  const options = [a, b, c, d, e, f];
  const filled = options.filter(Boolean);
  const section = sectionName ? sections.find((s) => s.title.toLowerCase() === sectionName.toLowerCase()) : sections[0];

  if (!section) throw new Error(`Section "${sectionName}" is not in this test`);
  if (!question) throw new Error('Question is empty');
  if (!correct) throw new Error('Correct answer is empty');

  let type = 'text';
  let answer = [correct];
  if (filled.length) {
    if (filled.length < 2) throw new Error('Fill at least 2 options');
    if (new Set(filled).size < filled.length) throw new Error('Two options are the same');
    if (!/^[A-F](\s*,\s*[A-F])*$/i.test(correct))
      throw new Error('Correct answer must be a letter like B, or letters like B, C');
    const letters = [...new Set(correct.toUpperCase().split(/\s*,\s*/))];
    answer = letters.map((letter) => options['ABCDEF'.indexOf(letter)]);
    if (answer.includes('')) throw new Error(`Correct answer is ${correct}, but that option is empty`);
    type = letters.length > 1 ? 'multiple' : 'single';
  }

  const marksValue = Number(marks || 1);
  const minusValue = Math.abs(Number(minus || 0));
  if (!(marksValue > 0) || Number.isNaN(minusValue))
    throw new Error('Marks must be a number above 0, and the cut must be a number');
  return {
    section_id: section.id,
    section: section.title,
    type,
    question,
    options: filled,
    answer,
    marks: marksValue,
    minus_marks: minusValue,
  };
}

// checks every row, returns the good questions and the mistakes
export async function readQuestions(file, sections) {
  const { readSheet } = await import('read-excel-file/web-worker');
  const rows = await readSheet(file);
  if (HEAD.some((name, i) => rows[0]?.[i] !== name))
    return { questions: [], mistakes: ['Row 1: Keep the heading row of the sample file as it is.'] };

  const questions = [];
  const mistakes = [];
  rows.forEach((row, i) => {
    if (i === 0 || !row.some((cell) => cell !== null)) return; // heading or empty row
    try {
      questions.push(readRow(row, sections));
    } catch (err) {
      mistakes.push(`Row ${i + 1}: ${err.message}.`);
    }
  });
  if (!questions.length && !mistakes.length) mistakes.push('The first sheet is empty.');
  return { questions, mistakes };
}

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

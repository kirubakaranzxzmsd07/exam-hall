// highest marks first, same marks get the same rank, absent people come last
export function rankList(candidates) {
  const written = candidates.filter((c) => c.result).sort((a, b) => b.result.total - a.result.total);
  const absent = candidates.filter((c) => c.exam_id && !c.result);
  const rankOf = (c) => written.findIndex((x) => x.result.total === c.result.total) + 1;
  return [...written.map((c) => ({ ...c, rank: rankOf(c) })), ...absent];
}

export function resultText(c) {
  if (!c.result) return 'Absent';
  if (c.result.pass === null) return '';
  return c.result.pass ? 'Pass' : 'Fail';
}

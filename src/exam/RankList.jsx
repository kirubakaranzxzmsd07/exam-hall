// everyone who wrote the test, highest marks first
export default function RankList({ ranks, examId, t }) {
  return (
    <section className="rank-list">
      <h2>{t('Rank list')}</h2>
      <ul>
        {ranks.map((r) => (
          <li key={r.examId} className={r.examId === examId ? 'me' : ''}>
            <span className={r.examId === examId ? 'bubble on' : 'bubble'}>{r.rank}</span>
            <span>
              {r.name}
              <small>{t('ID {0}', r.examId)}</small>
            </span>
            <b>{r.total}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

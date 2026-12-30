const sending = new Set(); // POST requests waiting for an answer

export async function api(url, method = 'GET', body) {
  // double click: the same request is already going, so do nothing
  if (method === 'POST' && sending.has(url)) return new Promise(() => {});
  if (method === 'POST') sending.add(url);

  const json = JSON.stringify(body);
  const res = await fetch('/api' + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: json,
    keepalive: json?.length < 15000, // still sent if the page is closing, works only for small data
    signal: AbortSignal.timeout?.(15000), // weak internet: stop waiting and try again
  })
    .catch(() => {
      throw new Error('No internet. Check your connection and try again.');
    })
    .finally(() => sending.delete(url));

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status });
  return data;
}

// sum(sections, 'minutes') -> total minutes
export const sum = (list, key) => list.reduce((total, item) => total + item[key], 0);

// 3725 -> 1:02:05
export function clock(seconds) {
  const two = (n) => String(Math.floor(n)).padStart(2, '0');
  const minutes = `${two((seconds / 60) % 60)}:${two(seconds % 60)}`;
  return seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${minutes}` : minutes;
}

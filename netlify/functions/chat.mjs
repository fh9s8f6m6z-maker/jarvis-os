const reply = (status, data) => Response.json(data, { status });

export default async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  const key = process.env.ANTHROPIC_API_KEY, pass = process.env.APP_PASSWORD;
  if (!key || !pass) return reply(500, { error: 'Server settings are missing.' });
  let body;
  try { body = await req.json(); } catch { return reply(400, { error: 'Bad request.' }); }
  if (body.password !== pass) return reply(401, { error: 'Wrong password.' });
  const messages = body.messages;
  if (!Array.isArray(messages) || !messages.length || messages.length > 20 ||
      !messages.every(m => ['user', 'assistant'].includes(m?.role) && typeof m.content === 'string') ||
      JSON.stringify(messages).length > 30000)
    return reply(400, { error: 'Message is too long or invalid.' });
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 1000, messages })
  });
  const data = await res.json();
  if (!res.ok) {
    console.error(res.status, data.error?.message);
    return reply(502, { error: `Claude API error ${res.status}. Check your key and credit.` });
  }
  return reply(200, { text: data.content.filter(b => b.type === 'text').map(b => b.text).join('') });
};

export const config = { path: '/api/chat' };


const MODEL = 'gemini-3.5-flash-lite';
const reply = (status, data) => Response.json(data, { status });

export default async (req) => {
  const key = process.env.GEMINI_API_KEY, pass = process.env.APP_PASSWORD;
  if (req.method === 'GET') {
    const configured = Boolean(key && pass);
    return reply(configured ? 200 : 503, {
      configured,
      model: MODEL,
      error: configured ? undefined : 'Server settings are missing. Add GEMINI_API_KEY and APP_PASSWORD in Netlify.'
    });
  }
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  if (!key || !pass) return reply(500, { error: 'Server settings are missing.' });

  let body;
  try { body = await req.json(); } catch { return reply(400, { error: 'Bad request.' }); }
  if (body?.password !== pass) return reply(401, { error: 'Wrong password.' });

  const messages = body.messages;
  if (!Array.isArray(messages) || !messages.length || messages.length > 20 ||
      !messages.every(m => ['user', 'assistant'].includes(m?.role) && typeof m.content === 'string') ||
      JSON.stringify(messages).length > 30000)
    return reply(400, { error: 'Message is too long or invalid.' });

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: messages.map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }]
        })),
        generationConfig: { maxOutputTokens: 2000 }
      })
    });
    const data = await res.json();
    if (!res.ok) {
      console.error(res.status, data.error?.message);
      const detail = typeof data.error?.message === 'string'
        ? data.error.message.slice(0, 400)
        : 'Google did not provide an error description.';
      const msg = res.status === 429
        ? 'Gemini limit reached. Wait and try again.'
        : `Gemini API error ${res.status}: ${detail}`;
      return reply(502, { error: msg });
    }
    const text = (data.candidates?.[0]?.content?.parts || [])
      .filter(p => p.text && !p.thought).map(p => p.text).join('');
    if (!text) return reply(502, { error: 'Gemini returned no answer. Try rephrasing.' });
    return reply(200, { text });
  } catch (err) {
    console.error(err.message);
    return reply(502, { error: 'Could not reach Gemini. Try again.' });
  }
};

export const config = { path: '/api/chat' };

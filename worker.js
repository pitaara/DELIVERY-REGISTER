export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname !== '/api/read') return env.ASSETS.fetch(req);

    const J = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
    if (req.method !== 'POST') return J({ error: 'POST only' }, 405);
    const origin = req.headers.get('Origin');
    if (origin && origin !== url.origin) return J({ error: 'not allowed' }, 403);
    if (!env.GEMINI_API_KEY) return J({ error: 'GEMINI_API_KEY set nahi hai' }, 500);

    let image;
    try { ({ image } = await req.json()); } catch (e) { return J({ error: 'bad request' }, 400); }
    if (!image || image.length > 6_000_000) return J({ error: 'image missing ya bahut badi' }, 400);

    const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const prompt = 'यह एक भारतीय दुकान के बिल की फोटो है। इसमें से ये जानकारी निकालो और सिर्फ JSON दो, कुछ और नहीं: ' +
      '{"bill_no":"","name":"ग्राहक का नाम","mobile":"10 अंकों का मोबाइल नंबर, सिर्फ अंक","amount":"कुल बिल अमाउंट, सिर्फ संख्या"}. ' +
      'जो न मिले वहाँ खाली स्ट्रिंग दो।';

    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: image } }, { text: prompt }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json' }
      })
    });
    if (!r.ok) return J({ error: 'AI error ' + r.status }, r.status === 429 ? 429 : 502);
    try {
      const d = await r.json();
      const t = d.candidates[0].content.parts.map(p => p.text || '').join('').replace(/```json|```/g, '').trim();
      const o = JSON.parse(t);
      return J({ bill_no: o.bill_no || '', name: o.name || '', mobile: o.mobile || '', amount: o.amount || '' });
    } catch (e) { return J({ error: 'padh nahi paaya' }, 502); }
  }
};

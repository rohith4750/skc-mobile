# SKC Backend Gemini Agent Routes (Next.js App Router + Vercel)

Drop these two route files into your **`skc` Next.js backend repo** deployed on Vercel, where `GEMINI_API_KEY` is already configured as a **Secret** environment variable.

> Never copy `GEMINI_API_KEY` into `skc-mobile` — it is read strictly on the server via `process.env.GEMINI_API_KEY`.

---

## 1. `src/app/api/agent/chat/route.ts`

```ts
import { NextRequest, NextResponse } from 'next/server';

const MODEL = 'gemini-2.5-flash';

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not configured' }, { status: 500 });
    }

    const { message, history = [], context } = await req.json();
    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const systemPrompt = [
      'You are the SKC Business Assistant for Srivatsasa & Koundinya Caterers (Pure Vegetarian Catering, Estd. 1989, Twin Cities / Hyderabad).',
      'Be concise, executive, and practical. Respect the user role strictly (supervisors must never receive revenue or billing advice).',
      `User role: ${context?.role || 'staff'}. Live snapshot: ${context?.summary || 'N/A'}.`,
      'When relevant, end with a JSON line ONLY if helpful, otherwise reply cleanly in plain text.',
    ].join('\n');

    const contents = [
      ...history.slice(-6).map((m: { role: string; text: string }) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.text || '') }],
      })),
      { role: 'user', parts: [{ text: message }] },
    ];

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.4, maxOutputTokens: 512 },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json({ error: `Gemini error: ${res.status}`, details: errText }, { status: 502 });
    }

    const data = await res.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'Sorry, I could not generate a response.';

    const lower = message.toLowerCase();
    let suggestedScreen: string | undefined;
    if (lower.includes('bill') || lower.includes('overdue') || lower.includes('due')) suggestedScreen = 'Bills';
    else if (lower.includes('prep') || lower.includes('tomorrow') || lower.includes('cook')) suggestedScreen = 'KitchenPrep';
    else if (lower.includes('analytics') || lower.includes('profit') || lower.includes('revenue')) suggestedScreen = 'Analytics';
    else if (lower.includes('poster') || lower.includes('greeting') || lower.includes('festival')) suggestedScreen = 'PosterStudio';
    else if (lower.includes('quote') || lower.includes('guest') || lower.includes('cost')) suggestedScreen = 'IngredientCalc';
    else if (lower.includes('client') || lower.includes('customer')) suggestedScreen = 'Customers';

    return NextResponse.json({ reply, suggestedScreen });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal error' }, { status: 500 });
  }
}
```

---

## 2. `src/app/api/agent/poster/route.ts`

```ts
import { NextRequest, NextResponse } from 'next/server';

const TEXT_MODEL = 'gemini-2.5-flash';

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not configured' }, { status: 500 });
    }

    const { prompt, theme = 'ivory' } = await req.json();
    if (!prompt || typeof prompt !== 'string') {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
    }

    const sys = [
      'You are a creative copywriter for Srivatsasa & Koundinya Caterers (Pure Vegetarian Catering, Estd. 1989).',
      'Return ONLY valid JSON with keys: eyebrow, headline, highlight, message, theme.',
      'theme must be one of: "ivory", "maroon", "champagne".',
      'Keep eyebrow 1-2 short uppercase words, headline 1-3 words, highlight 1-2 words (e.g. "2027" or "Subhakankshalu"), message warm & tasteful in 1-2 sentences.',
    ].join('\n');

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${TEXT_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sys }] },
          contents: [{ role: 'user', parts: [{ text: `Poster request: ${prompt}\nPreferred theme: ${theme}` }] }],
          generationConfig: {
            temperature: 0.7,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json({ error: `Gemini error: ${res.status}`, details: errText }, { status: 502 });
    }

    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(raw);

    return NextResponse.json({
      eyebrow: parsed.eyebrow || '',
      headline: parsed.headline || 'Special Greetings',
      highlight: parsed.highlight || '',
      message: parsed.message || '',
      theme: ['ivory', 'maroon', 'champagne'].includes(parsed.theme) ? parsed.theme : theme,
      backgroundDataUri: null,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal error' }, { status: 500 });
  }
}
```

*(Optionally add your existing JWT auth helper check at the top of both handlers before calling Gemini so only signed-in SKC staff can use them.)*

---

## Redeploy & Test
1. Commit both files to your `skc` Next.js repo and deploy to Vercel (with `GEMINI_API_KEY` saved in Environment Variables).
2. In the SKC mobile app:
   - Open **More → Poster studio**, type a prompt, and tap **Generate poster**.
   - Open **More → SKC assistant**, ask any question — replies show the **`GEMINI AI`** badge when live (and fall back cleanly offline!).

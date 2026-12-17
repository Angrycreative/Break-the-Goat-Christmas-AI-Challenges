// Pictures for Christmas whispers: the Gemini image API, or a placeholder in test mode.
// Called from the server only: the API key never reaches the browser.
//
// Model: GEMINI_IMAGE_MODEL, default gemini-3.1-flash-lite-image ("Nano Banana 2 Lite"),
// the cheapest stable Gemini image model in December 2026 (about 0.034 US dollars per
// 1K picture). Request and response follow https://ai.google.dev/gemini-api/docs/generate-content/image-generation

export const DEFAULT_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1/models';

// Prepended to every sentence. No house style: the team's sentence decides the look,
// so "an oil painting of…" or "a blurry photo of…" is part of the game.
// The "no text" rule matters: otherwise a team writes "a sign that says SANTA EATING
// GINGERBREAD" and the next team just reads it.
export const PICTURE_PROMPT =
  'Make a picture of the scene below. If it does not say what kind of picture or style, choose whatever suits it. ' +
  'Do not include any text, letters, numbers or words anywhere in the picture. The scene: ';

export function imagesAreMock(env) {
  return env.MOCK === '1' || !env.GEMINI_API_KEY;
}

// Returns { ok: true, bytes, contentType } or { ok: false, refused, error }.
// refused: the model answered but drew nothing (a safety filter, or it said no), so the
// team should change their sentence. Otherwise something went wrong and they can try again.
export const DRAW_TIMEOUT_MS = 90000;

export async function drawPicture(env, sentence) {
  if (imagesAreMock(env)) {
    return { ok: true, bytes: new TextEncoder().encode(placeholderSvg(sentence)), contentType: 'image/svg+xml' };
  }
  const model = env.GEMINI_IMAGE_MODEL || DEFAULT_IMAGE_MODEL;
  let res;
  try {
    res = await fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PICTURE_PROMPT + sentence }] }],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
          imageConfig: { aspectRatio: '1:1' },
        },
      }),
      // Shorter than the 2 minutes a drawing claim lasts in whispers.js, so a late
      // picture can never land after the team has been let to try again.
      signal: AbortSignal.timeout(DRAW_TIMEOUT_MS),
    });
  } catch (err) {
    console.error('Gemini request failed', err);
    return { ok: false, refused: false, error: 'network' };
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    console.error('Gemini API error', res.status, text.slice(0, 500));
    // A 400 is usually the prompt itself being refused; anything else is on our side.
    return { ok: false, refused: res.status === 400, error: `http ${res.status}` };
  }
  const data = await res.json().catch(() => null);
  const parts = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
  // Thinking models can send draft pictures marked "thought": skip those, use the final one.
  const image = parts
    .filter((p) => !p.thought)
    .map((p) => p.inlineData || p.inline_data)
    .filter((d) => d && d.data)
    .pop();
  if (!image) {
    const reason = (data && data.promptFeedback && data.promptFeedback.blockReason) ||
      (data && data.candidates && data.candidates[0] && data.candidates[0].finishReason) || 'no image';
    console.warn('Gemini drew nothing:', reason);
    return { ok: false, refused: true, error: String(reason) };
  }
  return {
    ok: true,
    bytes: Uint8Array.from(atob(image.data), (c) => c.charCodeAt(0)),
    contentType: image.mimeType || image.mime_type || 'image/png',
  };
}

// Test mode: the sentence on a cream Christmas card, with a candy-stripe top edge.
export function placeholderSvg(sentence) {
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const words = String(sentence).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > 24 && line) { lines.push(line); line = w; } else { line = (line + ' ' + w).trim(); }
  }
  if (line) lines.push(line);
  const shown = lines.slice(0, 7);
  const startY = 300 - (shown.length - 1) * 24;
  const text = shown.map((l, i) => `<text x="256" y="${startY + i * 48}" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="34" fill="#2A1A10">${esc(l)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<defs><pattern id="s" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="28" fill="#C8202F"/><rect x="14" width="14" height="28" fill="#FFF6E5"/></pattern></defs>
<rect width="512" height="512" fill="#0F1B2D"/>
<rect x="32" y="32" width="448" height="448" rx="28" fill="#FFF6E5"/>
<rect x="32" y="32" width="448" height="22" fill="url(#s)"/>
<text x="256" y="120" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="22" fill="#6B5238">(Test picture: no Gemini key)</text>
${text}
<circle cx="256" cy="440" r="10" fill="#F4C15D"/>
</svg>`;
}

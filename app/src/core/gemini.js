// Client minimal pour l'API Gemini (offre gratuite, clé personnelle de Pablo).

export const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/';
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

const LIMBS = ['MG', 'MD', 'P'];

export function buildGeminiRequest({ jpegBase64, holdCount, route, climber }) {
  const prompt = [
    `Tu es coach d'escalade. Sur la photo, les prises de la voie sont entourées et numérotées de 1 à ${holdCount}, du bas vers le haut.`,
    `C'est une voie de type ${route.type}, cotation ${route.grade || 'inconnue'}. Le grimpeur mesure ${climber.heightCm} cm pour ${climber.armSpanCm} cm d'envergure.`,
    'Propose un enchaînement. Réponds uniquement en JSON : {"etapes":[{"prise":numéro,"membre":"MG"|"MD"|"P","conseil":"…"}],"passageCle":"…","conseils":["…"]}',
    'MG = main gauche, MD = main droite, P = pied. Conseils courts, en français.',
  ].join('\n');
  return {
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: jpegBase64 } }, { text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json' },
  };
}

function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [fenced?.[1], text, text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)];
  for (const c of candidates) {
    if (!c) continue;
    try {
      const v = JSON.parse(c);
      if (v && typeof v === 'object' && !Array.isArray(v)) return v;
    } catch { /* essai suivant */ }
  }
  return null;
}

export function parseGeminiResponse(json, holdCount) {
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  const obj = extractJson(text);
  if (!obj) return null;
  const etapes = (Array.isArray(obj.etapes) ? obj.etapes : [])
    .filter((e) => e && Number.isInteger(e.prise) && e.prise >= 1 && e.prise <= holdCount && LIMBS.includes(e.membre))
    .map((e) => ({ prise: e.prise, membre: e.membre, conseil: typeof e.conseil === 'string' ? e.conseil : '' }));
  const passageCle = typeof obj.passageCle === 'string' ? obj.passageCle : '';
  const conseils = (Array.isArray(obj.conseils) ? obj.conseils : []).filter((c) => typeof c === 'string' && c.trim());
  if (!etapes.length && !passageCle && !conseils.length) return null;
  return { etapes, passageCle, conseils };
}

export async function askGemini({ apiKey, model, jpegBase64, holdCount, route, climber, fetchFn = fetch }) {
  let res;
  try {
    res = await fetchFn(`${GEMINI_ENDPOINT}${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(buildGeminiRequest({ jpegBase64, holdCount, route, climber })),
    });
  } catch {
    return { ok: false, reason: 'hors_ligne' };
  }
  if (res.status === 429) return { ok: false, reason: 'quota' };
  if ([400, 401, 403].includes(res.status)) return { ok: false, reason: 'cle_invalide' };
  if (!res.ok) return { ok: false, reason: 'indisponible' };
  let body;
  try { body = await res.json(); } catch { return { ok: false, reason: 'reponse_invalide' }; }
  const suggestion = parseGeminiResponse(body, holdCount);
  return suggestion ? { ok: true, suggestion } : { ok: false, reason: 'reponse_invalide' };
}

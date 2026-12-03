// AI helpers: photo analysis (vision) and value estimates.
// Gemini API direct is the default. OpenRouter is an optional fallback when only OPENROUTER_API_KEY is set.
import sharp from 'sharp';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const GEMINI_VALUE_MODEL = process.env.GEMINI_VALUE_MODEL || GEMINI_MODEL;
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash';
// Used when the main model is overloaded, rate-limited or slow (common on the free tier).
const GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 120000;

// Gemini 2.5 lets us switch thinking off (fast, cheap). Newer models manage thinking themselves and
// their thinking tokens count toward the output limit, so they get more room instead.
function genConfig(model, maxTokens, extra = {}) {
  if (/^gemini-2\.5/.test(model)) return { ...extra, maxOutputTokens: maxTokens, thinkingConfig: { thinkingBudget: 0 } };
  return { ...extra, maxOutputTokens: Math.max(maxTokens * 4, 8192) };
}

export const aiEnabled = () => !!(GEMINI_API_KEY || OPENROUTER_API_KEY);
export const aiStatus = () => (GEMINI_API_KEY ? `Gemini (${GEMINI_MODEL})` : OPENROUTER_API_KEY ? `OpenRouter (${OPENROUTER_MODEL})` : 'DISABLED');

const ANALYZE_PROMPT = `Analyze this clothing item photo. Return ONLY valid JSON with no markdown formatting, no code fences.

NAMING RULES:
- Always put the brand name first: "Nike Air Force 1", "Cartier Santos Galbee", "Volcom Stone Graphic Tee"
- Try to identify the actual product/model name if possible (e.g. "Nike Blazer Mid 77" not "White High Top Sneakers")
- Include any visible reference numbers, style codes, or model numbers in the notes field
- If brand is unknown, just describe the item: "Black Leather Belt"

BRAND RULES:
- Look carefully at logos, tags, labels, buttons, zippers, and stitching patterns
- "Rolling Stones" is not a clothing brand — it's band merch, brand should be the actual manufacturer if visible
- For collaboration items use "Brand x Brand" format: "Nike x Undercover"

PRICING RULES:
- If the item is currently sold new at retail, use the NEW RETAIL price
- Only use resale pricing for items that are discontinued, vintage, or limited edition
- For watches and luxury goods, include any visible reference/model numbers for accurate pricing

Use this exact structure:
{
  "name": "Brand + product name e.g. Nike Air Force 1 Low White",
  "category": "one of: top, bottom, dress, outerwear, shoes, accessory, underwear, swimwear, activewear, other",
  "subcategory": "specific type e.g. t-shirt, jeans, sneakers, hat, watch, hoodie, jacket, shorts, polo, button-down, bomber, parka, boots, sandals, cap, beanie",
  "colors": { "primary": "#hex", "secondary": "#hex or null", "name": "color name e.g. black, navy, olive" },
  "brand": "brand name if visible, otherwise null",
  "brandDomain": "brand website domain e.g. nike.com, adidas.com — null if brand unknown",
  "season": ["array of: spring, summer, fall, winter"],
  "style": ["array of: casual, work, going-out, athletic, formal, date-night, travel"],
  "material": "best guess e.g. cotton, denim, leather, polyester, wool, nylon",
  "estimatedValue": "number in USD — use current NEW retail price if still sold, otherwise resale value",
  "valueReason": "1-2 sentences: state if price is retail or resale, cite source",
  "estimatedYear": "estimated year or decade e.g. '2019', '1990s', 'early 2000s'. null if truly impossible to estimate.",
  "notes": "any visible reference numbers, style codes, model numbers, or distinguishing details"
}`;

const KNOWN_DOMAINS = {
  'nike': 'nike.com', 'adidas': 'adidas.com', 'vans': 'vans.com',
  'casio': 'casio.com', 'diesel': 'diesel.com', 'wrangler': 'wrangler.com',
  'the north face': 'thenorthface.com', 'stone island': 'stoneisland.com',
  'stampd': 'stampd.com', 'golf wang': 'golfwang.com', "levi's": 'levi.com',
  'carhartt': 'carhartt.com', 'carhartt wip': 'carhartt-wip.com',
  'champion': 'champion.com', 'patagonia': 'patagonia.com',
  'gucci': 'gucci.com', 'prada': 'prada.com', 'balenciaga': 'balenciaga.com',
  'supreme': 'supremenewyork.com', 'stussy': 'stussy.com', 'kith': 'kith.com',
  'fear of god': 'fearofgod.com', 'yeezy': 'yeezy.com',
  'rolex': 'rolex.com', 'cartier': 'cartier.com', 'seiko': 'seikowatches.com',
};

function parseJson(text) {
  const cleaned = String(text).replace(/```json?\s*/g, '').replace(/```\s*/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  return JSON.parse(start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned);
}

async function geminiOnce(model, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), GEMINI_TIMEOUT_MS);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!r.ok) {
      const err = new Error(`Gemini API error ${r.status} (${model}): ${(await r.text()).replace(/\s+/g, ' ').slice(0, 300)}`);
      err.status = r.status;
      throw err;
    }
    const data = await r.json();
    return (data.candidates?.[0]?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
  } catch (e) {
    if (e.name === 'AbortError') {
      const err = new Error(`Gemini ${model} took longer than ${GEMINI_TIMEOUT_MS / 1000}s`);
      err.status = 0;
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// makeBody(model) builds the request for a given model (generation settings differ per model family).
// If the main model is overloaded, rate-limited or times out, try the fallback model once.
async function gemini(model, makeBody) {
  try {
    return await geminiOnce(model, makeBody(model));
  } catch (e) {
    const retryable = e.status === 0 || e.status === 429 || e.status >= 500;
    if (!retryable || !GEMINI_FALLBACK_MODEL || GEMINI_FALLBACK_MODEL === model) throw e;
    console.log(`  ${model} unavailable (${e.message.slice(0, 90)}); trying ${GEMINI_FALLBACK_MODEL}`);
    return geminiOnce(GEMINI_FALLBACK_MODEL, makeBody(GEMINI_FALLBACK_MODEL));
  }
}

async function openrouter(messages, maxTokens) {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: OPENROUTER_MODEL, messages, max_tokens: maxTokens }),
  });
  if (!r.ok) throw new Error(`OpenRouter API error ${r.status}`);
  const data = await r.json();
  return data.choices?.[0]?.message?.content || '';
}

// Downscale and flatten (cutouts have transparency) so the request stays small.
async function imageForModel(filePath) {
  return sharp(filePath).rotate().resize({ width: 1536, height: 1536, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer();
}

// opts.tagPath: optional close-up of the tag/label (guided capture). opts.hint: { label } = the type the owner picked.
export async function analyzeItemPhoto(filePath, opts = {}) {
  if (!aiEnabled()) throw new Error('No AI API key configured');
  const b64 = (await imageForModel(filePath)).toString('base64');
  const tagB64 = opts.tagPath ? (await imageForModel(opts.tagPath)).toString('base64') : null;
  const extra = [];
  if (opts.hint?.label) extra.push(`The owner says this item is: ${opts.hint.label}. Treat that as correct for the category.`);
  if (tagB64) {
    extra.push('The second image is a close-up of this item\'s tag, label or logo. Read it carefully: use any brand, '
      + 'product line, model or style code, size, material and country of origin for the name, brand, material, notes '
      + 'and pricing. Prefer what the tag says over guesses from the first image.');
  }
  const prompt = extra.length ? `${extra.join('\n')}\n\n${ANALYZE_PROMPT}` : ANALYZE_PROMPT;
  let text;
  if (GEMINI_API_KEY) {
    const parts = [{ inline_data: { mime_type: 'image/jpeg', data: b64 } }];
    if (tagB64) parts.push({ text: 'Image 2: tag / label close-up' }, { inline_data: { mime_type: 'image/jpeg', data: tagB64 } });
    parts.push({ text: prompt });
    text = await gemini(GEMINI_MODEL, (m) => ({
      contents: [{ parts }],
      generationConfig: genConfig(m, 2048, { responseMimeType: 'application/json' }),
    }));
  } else {
    const content = [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${b64}` } }];
    if (tagB64) content.push({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${tagB64}` } });
    content.push({ type: 'text', text: prompt });
    text = await openrouter([{ role: 'user', content }], 800);
  }
  const result = parseJson(text);
  if (result.brand && !result.brandDomain) {
    const key = result.brand.toLowerCase().trim();
    result.brandDomain = KNOWN_DOMAINS[key] || `${key.replace(/[^a-z0-9]/g, '')}.com`;
  }
  return result;
}

export async function estimateValue(item) {
  if (!aiEnabled()) throw new Error('No AI API key configured');
  const prompt = `Find the accurate current value of this item. Search the web for real prices.

Item: ${item.name}
Brand: ${item.brand || 'unknown'}
Category: ${item.category} / ${item.subcategory || ''}
Material: ${item.material || 'unknown'}
Color: ${item.color_name || 'unknown'}
${item.notes ? `Reference/Model info: ${item.notes}` : ''}

PRICING RULES:
- FIRST check if this item is currently sold new at retail AND still in stock. If yes, use the NEW RETAIL price.
- If the item is discontinued or no longer in stock anywhere: use REALISTIC resale value, not the highest listing. Look at actual SOLD prices and average listings, not outliers.
- For watches and luxury goods: search using any reference numbers or model numbers provided. These are critical for accurate pricing.
- For collaboration/limited items: check StockX, Grailed, GOAT for current market price.
- Aim for a realistic "what would this actually sell for today" price, not the highest possible asking price. Factor in that items lose value over time unless they are rare/limited/hype.

Search the brand's official site, Google Shopping, StockX, Grailed, eBay sold listings, TheRealReal, GOAT, Depop.

Return ONLY valid JSON, no code fences: { "estimatedValue": "number, no $", "valueReason": "1-2 sentences: state if retail or resale price, cite the source/platform and specific prices found", "estimatedYear": "year or decade, null if unknown" }`;

  if (!GEMINI_API_KEY) return parseJson(await openrouter([{ role: 'user', content: prompt }], 300));

  const body = (search) => (m) => ({
    contents: [{ parts: [{ text: prompt }] }],
    ...(search ? { tools: [{ google_search: {} }] } : {}),
    generationConfig: genConfig(m, 1024),
  });
  try {
    return parseJson(await gemini(GEMINI_VALUE_MODEL, body(true)));
  } catch (e) {
    // Google Search grounding isn't part of the free tier (HTTP 429 "quota", or 403/400). Fall back to the
    // model's own price knowledge and say so in the reason, rather than failing.
    if (![400, 403, 429].includes(e.status)) throw e;
    console.log(`  web search unavailable (${e.status}); estimating value without it`);
    const result = parseJson(await gemini(GEMINI_VALUE_MODEL, body(false)));
    if (result.valueReason) result.valueReason = `${result.valueReason} (Estimated without a live web search.)`;
    return result;
  }
}

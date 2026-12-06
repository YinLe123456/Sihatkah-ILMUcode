// Supabase Edge Function: analyse-food
//
// Real AI food analysis pipeline for Sihatkah:
//   1. ILMU Vision identifies the dish and its components with edible weights.
//      Malaysian/Singaporean dishes are decomposed into named components.
//   2. Reference matching, in priority order:
//        a. APPROVED REGIONAL WHOLE-DISH references (food_reference, verified
//           rows — the hawker/MyFCD dataset). A dish like roti canai matches
//           the "Roti Prata (Plain/Kosong)" whole-dish row, NOT component
//           guesses. Whole-dish matches REPLACE component-level matching for
//           those components (no double counting).
//        b. Component-level references (MyFCD verified, then USDA) for the
//           remaining components, gated by an AI suitability check so that
//           "flatbread crackers" or "enchilada sauce" style keyword matches
//           are rejected.
//   3. Nutrients = per-100g reference × edible grams, with preparation
//      references as eaten. Missing nutrients stay null — never zero. Partial matches
//      are labelled. Confidence is computed from match quality, portion
//      uncertainty and data completeness.
//
// Auth: Supabase user JWT required. Secrets: ILMU_API_KEY, ILMU_API_KEY2,
// USDA_API_KEY. Photos are processed in memory only and never stored.
//
// Logs: [DISH] [MATCH] [REJECT] [NO-MATCH] [USDA] [CACHE] [CONF] [SUMMARY]

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const ILMU_API_URL = 'https://api.ilmu.ai/v1/chat/completions'
const ILMU_VISION_MODEL = 'ilmu-vision-v1.3'
const USDA_SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

const rateBuckets = new Map<string, number[]>()
function rateLimited(userId: string): boolean {
  const now = Date.now()
  const windowMs = 10 * 60 * 1000
  const max = 10
  const hits = (rateBuckets.get(userId) ?? []).filter((t) => now - t < windowMs)
  if (hits.length >= max) return true
  hits.push(now)
  rateBuckets.set(userId, hits)
  return false
}

// ---------------------------------------------------------------------------
// ILMU Vision
// ---------------------------------------------------------------------------
interface VisionResult {
  food_name: string
  alternative_names?: string[]
  recognition_uncertainty?: 'low' | 'medium' | 'high'
  food_category?: 'meal' | 'beverage' | 'packaged_snack' | 'fruit' | 'unknown'
  brand?: string | null
  product_name?: string | null
  serving_label: string
  ingredients: Array<{
    name: string
    portion_description: string
    estimated_grams: number | null
    confidence: 'high' | 'medium' | 'low'
  }>
  cooking_method: string
  questions: string[]
  /** Structured clarification metadata per question: which ingredient it
   *  affects, why it matters, and suggested answer options. */
  question_details?: Array<{
    question: string
    ingredient: string | null
    reason: string
    options: string[]
    /** Which nutrient/reference the answer changes. */
    affects: string
  }>
}

function visionSystemPrompt(answers?: Record<string, string> | null): string {
  let p = `You are a nutrition vision assistant specialised in Malaysian and Singaporean hawker cuisine, as well as common international dishes. The user photographed a meal or drink. Analyse ONLY what is visible (plus the clarification answers provided, if any).

For regional dishes (roti canai, nasi lemak, char kuey teow, laksa, nasi kandar, teh tarik, etc.):
- Identify the DISH first and report it as food_name.
- Decompose into components: the staple (e.g. one piece of flatbread for roti canai) plus ACCOMPANIMENTS (sauces, dhal, sambal, sugar) as SEPARATE ingredients, each with its own weight.
- Estimate sauce separately: a small dip differs from a full bowl. Count distinct bread pieces, not folds or torn fragments. Report total edible grams for all pieces and ask how many were consumed. Never assume the entire photographed meal was eaten.
- Name components in SIMPLE ENGLISH (e.g. "wheat flatbread (roti canai)", "dhal gravy", "chili sambal", "white rice"), not Malay-only terms.

Return ONLY valid JSON (no markdown) matching exactly:
{"food_name":"<dish name>","alternative_names":["<other known aliases, Malay/Chinese/English>"],"recognition_uncertainty":"low|medium|high","food_category":"meal|beverage|packaged_snack|fruit|unknown","brand":"<brand name if visible, else null>","product_name":"<full product name if packaged, else null>","serving_label":"<e.g. 1 plate (~350 g) or 1 cup (500 ml) or 1 packet (77 g)>","ingredients":[{"name":"<component in English>","portion_description":"<e.g. 1 piece>","estimated_grams":<number or null>,"confidence":"high|medium|low"}],"cooking_method":"<fried/steamed/grilled/raw/unknown>","questions":["<question>"...]

Rules:
- estimated_grams = EDIBLE prepared weight of that component alone. If not estimable, use null.
- Cover Malaysian, Singaporean, Chinese, Indian, Mamak, Peranakan, Western foods, fruits, beverages and mixed plates.
- Identify each visible component SEPARATELY (staple, proteins, vegetables, sauces, drinks) - never collapse a mixed plate into one generic dish.
- MULTIPLE ITEMS: analyse the ENTIRE photograph. If it contains several plates, bowls, cups, glasses, bottles, packets or separate dishes, list EVERY food and beverage item as its own ingredient — including beverages placed beside or behind the main dish. Do not stop at the largest or most central item.
- alternative_names: 1-4 well-known aliases of the dish (Malay/Chinese/English variants). Empty array if none.
- recognition_uncertainty: "low" when the dish and components are clear, "medium" if partly guessed, "high" if unclear or unfamiliar.
- food_category: "beverage" for cups/bottles/cans (bubble tea, teh tarik, coffee, smoothies, soft drinks), "packaged_snack" when a branded package/label/barcode is clearly visible (Maggi, Mamee, Milo, KitKat, Super Ring...), "meal" otherwise.
- For packaged products: read product_name, brand and any visible nutrition label values; report the serving basis in serving_label (per 100 g / per 100 ml / per packet with grams).
- If a barcode is visible, include it in product_name as "barcode:<digits>".
- One physical piece of food must appear exactly once. Never split one item into multiple ingredients, and never also add the dish as a whole when its components are listed.
- FRIED vs PLAIN: distinguish carefully. "Nasi goreng", "mee goreng", "char kuey teow", "kway teow goreng" are FRIED dishes cooked in oil — name them exactly that way. Only use "white rice" / "plain rice" for clearly plain steamed rice. If the dish name contains "goreng" (fried), the staple is the fried version, never plain white rice. NEVER convert plain steamed rice into a fried dish on your own — if the preparation of rice is visually uncertain, keep it as "white rice" and ask the user.
- Ask about hidden oil/sugar instead of adding ingredients already included in a prepared dish. For roti canai, name the bread "roti canai" and list each visible sauce separately. For an apple, use "apple, raw". Name each prepared component as eaten.
- Add a STANDALONE cooking-oil component ONLY when oil is visibly separate or the user's clarification answers state oil/butter/ghee was used in cooking a component that is NOT already a known fried dish with oil included in its reference (e.g. user-fried rice at home, stir-fried vegetables). For recognised fried dishes (nasi goreng, mee goreng, char kuey teow, etc.) do NOT add a separate oil ingredient — the fried-dish reference already includes cooking oil.
- cooking_method: report how the component was actually cooked — fried (wok/deep-fried, glistening surface), steamed, boiled, grilled/charred, raw, or unknown. Never report "steamed" for glistening/oil-cooked food.
- questions: 0-4 short clarification questions about uncertain items ONLY (number of pieces, sauce/dhal quantity, hidden sugar, milk in drinks, oil/butter/ghee used in cooking when the dish is home-cooked or the cooking method is uncertain, and whether rice is fried or plain when unclear). If everything is clear, return []. ALWAYS include a sauce/dhal/gravy quantity question for Mamak and Indian meals (roti canai, prata, naan, thosai) — gravy amount drives most of the sodium and energy variation.
- question_details: structured metadata for the SAME questions, in the same order. Each entry:
  {"question":"<the exact question text>","ingredient":"<affected component name or null>","reason":"<why this matters for nutrition>","options":["<3-5 concrete answer choices>"],"affects":"<portion|preparation|reference|hidden-ingredient>"}
  Only ask questions whose answers genuinely change the nutritional result. If the meal is unambiguous, return question_details: [].
- For beverages with stated sweetness levels: 0% sweetness does NOT mean zero sugar - milk, toppings and premixed powders still contain sugar. Note this in a clarification question.
- Never output glucose/blood-sugar values. Never output nutrient numbers.

`
  if (answers && Object.keys(answers).length > 0) {
    p += `The user answered these clarifications from a previous pass: ${JSON.stringify(answers)}. Incorporate them (e.g. set the confirmed piece count or sauce weight) and return questions: [] unless something remains genuinely unclear.`
  } else {
    p += 'No clarification answers yet — generate questions for uncertain items.'
  }
  return p
}

async function callIlmuVision(
  image: string,
  answers?: Record<string, string> | null,
): Promise<VisionResult> {
  const keys = [Deno.env.get('ILMU_API_KEY'), Deno.env.get('ILMU_API_KEY2')].filter(
    (k): k is string => Boolean(k),
  )
  if (keys.length === 0) throw new Error('VISION_NO_KEY')
  for (const key of keys) {
    const res = await fetch(ILMU_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: ILMU_VISION_MODEL,
        messages: [
          { role: 'system', content: visionSystemPrompt(answers) },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Analyse this meal photograph.' },
              { type: 'image_url', image_url: { url: image, detail: 'high' } },
            ],
          },
        ],
        max_tokens: 900,
        temperature: 0,
      }),
    })
    if (res.ok) {
      const data = await res.json()
      const content: string = (data.choices?.[0]?.message?.content ?? '')
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```\s*$/, '')
        .trim()
      const parsed = JSON.parse(content) as VisionResult
      if (typeof parsed.food_name !== 'string' || !parsed.food_name.trim() || !Array.isArray(parsed.ingredients) || !parsed.ingredients.length || parsed.ingredients.length > 20) {
        throw new Error('VISION_MALFORMED')
      }
      parsed.ingredients = parsed.ingredients.filter(i=>i && typeof i.name==='string' && i.name.trim()).map(i=>({...i, portion_description:typeof i.portion_description==='string'?i.portion_description:'unknown',estimated_grams:typeof i.estimated_grams==='number' && Number.isFinite(i.estimated_grams) && i.estimated_grams>0 && i.estimated_grams<5000?i.estimated_grams:null}))
      if (!parsed.ingredients.length) throw new Error('VISION_MALFORMED')
      parsed.questions = Array.isArray(parsed.questions) ? parsed.questions.filter(q=>typeof q==='string').slice(0,4) : []
      return parsed
    }
    console.error('ILMU API error:', res.status)
    if (res.status === 429) throw new Error('VISION_RATE')
    if (res.status >= 500 || res.status === 401 || res.status === 403) continue
    throw new Error('VISION_FAILED')
  }
  throw new Error('VISION_FAILED')
}

/** Small text-only ILMU completion used for suitability verification. */
async function ilmuTextComplete(system: string, user: string): Promise<string> {
  const keys = [Deno.env.get('ILMU_API_KEY'), Deno.env.get('ILMU_API_KEY2')].filter(
    (k): k is string => Boolean(k),
  )
  if (keys.length === 0) throw new Error('VISION_NO_KEY')
  for (const key of keys) {
    const res = await fetch(ILMU_API_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: ILMU_VISION_MODEL,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        max_tokens: 220,
        temperature: 0,
      }),
    })
    if (res.ok) {
      const data = await res.json()
      return (data.choices?.[0]?.message?.content ?? '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
    }
    console.error('ILMU API error (verify):', res.status)
    if (res.status === 429) throw new Error('VISION_RATE')
    if (res.status >= 500 || res.status === 401 || res.status === 403) continue
    throw new Error('VISION_FAILED')
  }
  throw new Error('VISION_FAILED')
}

// ---------------------------------------------------------------------------
// Nutrient reference model + cache
// ---------------------------------------------------------------------------
interface IngredientNutrients {
  kcal: number | null
  carbs: number | null
  sugar: number | null
  sodium: number | null
  protein: number | null
  fat: number | null
  satfat: number | null
  /** Dietary trans fat (g/100g) — optional, from reference data when present. */
  transfat: number | null
  /** Added sugars (g/100g) when the product declares them — NOT free sugar. */
  addedSugar?: number | null
  /** Dietary cholesterol (mg/100g) — food content, NOT a blood measurement. */
  dietChol: number | null
  fibre: number | null
}

interface LookupResult {
  per100g: IngredientNutrients
  source: string
  kind: 'myfcd' | 'usda'
  /** True when the reference describes the food as eaten (whole dish). */
  prepared: boolean
}

function emptyNutrients(): IngredientNutrients {
  return { kcal: null, carbs: null, sugar: null, freeSugar: null, sodium: null, protein: null, fat: null, satfat: null, transfat: null, dietChol: null, fibre: null }
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const CACHE_MAX = 500
const lookupCache = new Map<string, { result: LookupResult | null; at: number }>()

function cacheKey(source: 'myfcd' | 'usda', term: string): string {
  return `${source}:${term.toLowerCase().trim()}`
}
function cacheGet(key: string): LookupResult | null | undefined {
  const hit = lookupCache.get(key)
  if (!hit) return undefined
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    lookupCache.delete(key)
    return undefined
  }
  console.log(`[CACHE] hit ${key}`)
  return hit.result
}
function cacheSet(key: string, result: LookupResult | null) {
  cacheSetTtl(key, result, CACHE_TTL_MS)
}

/** cacheSet with an explicit TTL — rejections use a short TTL (10 min) so a
 *  transient AI misfire or empty query never blocks an ingredient for a day. */
function cacheSetTtl(key: string, result: LookupResult | null, ttlMs: number) {
  if (lookupCache.size >= CACHE_MAX) {
    const oldest = lookupCache.keys().next().value
    if (oldest !== undefined) lookupCache.delete(oldest)
  }
  lookupCache.set(key, { result, at: Date.now() - (CACHE_TTL_MS - ttlMs) })
}

// ---------------------------------------------------------------------------
// Dish aliases (Malaysian / Singaporean). The FIRST matching alias chain is
// the preferred whole-dish interpretation; "preferredRef" names the regional
// whole-dish rows to try before anything else.
// ---------------------------------------------------------------------------
const DISH_ALIASES: Record<string, { preferredRef: string[]; usda: string[] }> = {
  'roti canai': { preferredRef: ['roti prata plain kosong', 'roti prata plain', 'roti canai plain', 'roti canai kosong', 'roti prata'], usda: ['paratha', 'parotta'] },
  'roti prata': { preferredRef: ['roti prata plain kosong', 'roti prata plain', 'roti canai plain', 'roti canai kosong', 'roti prata'], usda: ['paratha', 'parotta'] },
  'roti prata egg': { preferredRef: ['roti telur', 'roti prata egg'], usda: ['egg paratha'] },
  'roti canai telur': { preferredRef: ['roti telur', 'roti prata egg'], usda: ['egg paratha'] },
  'roti telur': { preferredRef: ['roti telur', 'roti prata egg'], usda: ['egg paratha'] },
  'char kuey teow': { preferredRef: ['char kway teow'], usda: ['fried rice noodles'] },
  'roti bakar': { preferredRef: [], usda: ['toast bread'] },
  'nasi lemak': { preferredRef: ['nasi lemak'], usda: ['coconut rice'] },
  'nasi goreng': { preferredRef: ['nasi goreng'], usda: ['fried rice'] },
  'mee goreng': { preferredRef: ['mee goreng'], usda: ['fried noodles'] },
  'char kway teow': { preferredRef: ['char kway teow', 'kway teow'], usda: ['fried rice noodles'] },
  'kway teow': { preferredRef: ['kway teow'], usda: ['rice noodle'] },
  'nasi kandar': { preferredRef: [], usda: ['rice curry'] },
  'laksa': { preferredRef: ['laksa', 'penang laksa'], usda: ['noodle soup'] },
  'mee rebus': { preferredRef: ['mee rebus'], usda: ['noodles gravy'] },
  'mee siam': { preferredRef: ['mee siam'], usda: ['rice noodles gravy'] },
  'mee soto': { preferredRef: ['mee soto', 'soto'], usda: ['noodle soup chicken'] },
  'soto': { preferredRef: ['soto'], usda: ['chicken soup'] },
  'teh tarik': { preferredRef: [], usda: ['milk tea'] },
  'satay': { preferredRef: [], usda: ['grilled meat skewers'] },
  'sate': { preferredRef: [], usda: ['grilled meat skewers'] },
  'rendang': { preferredRef: ['rendang'], usda: ['beef curry'] },
  'nasi ayam': { preferredRef: ['chicken rice'], usda: ['chicken rice'] },
  'chicken rice': { preferredRef: ['chicken rice'], usda: ['chicken rice'] },
  'nasi briyani': { preferredRef: ['nasi biryani', 'biryani'], usda: ['biryani'] },
  'biryani': { preferredRef: ['nasi biryani', 'biryani'], usda: ['biryani'] },
  'murtabak': { preferredRef: ['murtabak'], usda: ['stuffed pancake meat'] },
  'roti john': { preferredRef: ['roti john'], usda: ['stuffed bread meat'] },
  'naan': { preferredRef: ['naan'], usda: ['naan bread'] },
  'chapati': { preferredRef: ['chapati'], usda: ['chapati'] },
  'lor mee': { preferredRef: ['lor mee'], usda: ['noodles gravy'] },
  'wonton mee': { preferredRef: ['wonton mee'], usda: ['noodles pork'] },
  'hokkien mee': { preferredRef: ['hokkien mee'], usda: ['fried noodles shrimp'] },
  'bee hoon': { preferredRef: ['bee hoon'], usda: ['rice vermicelli'] },
  'maggi goreng': { preferredRef: [], usda: ['fried instant noodles'] },
  'curry puff': { preferredRef: ['curry puff'], usda: ['curry puff'] },
  'bak chang': { preferredRef: ['bak chang'], usda: ['rice dumpling'] },
  'lontong': { preferredRef: ['lontong'], usda: ['rice cake coconut'] },
  'ayam goreng': { preferredRef: ['ayam goreng'], usda: ['fried chicken'] },
  'porridge': { preferredRef: ['porridge'], usda: ['rice porridge'] },
  'bubur': { preferredRef: ['porridge'], usda: ['rice porridge'] },
}

/** Naive singular form for token comparison ('apples' -> 'apple'). */
function singularise(w: string): string {
  if (w.endsWith('ies')) return w.slice(0, -3) + 'y'
  if (w.endsWith('sses')) return w.slice(0, -2)
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) return w.slice(0, -1)
  return w
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9\p{L}]+/gu, ' ').trim().replace(/\s+/g, ' ')
}
function findDishAlias(name: string): { dish: string; entry: (typeof DISH_ALIASES)[string] } | null {
  const lower = ` ${normalizeName(name)} `
  for (const dish of Object.keys(DISH_ALIASES).sort((a,b) => b.length-a.length)) {
    if (lower.includes(` ${normalizeName(dish)} `)) return { dish, entry: DISH_ALIASES[dish] }
  }
  return null
}

// ---------------------------------------------------------------------------
// Regional whole-dish lookup: verified food_reference rows only, ranked.
// ---------------------------------------------------------------------------

/**
 * Candidate scoring for a regional reference row against a target name:
 * token overlap + alias containment. Returns a 0..1 similarity score.
 */
// Exact names/aliases or a reference with an explicit plain/kosong modifier.
// Never equate different dishes merely because a word such as "roti" overlaps.
function refSimilarity(target: string, refName: string): number {
  const t = normalizeName(target), r = normalizeName(refName)
  if (!t || !r) return 0
  if (t === r) return 1
  const plain = (x: string) => x.replace(/\b(plain|kosong)\b/g, '').replace(/\s+/g, ' ').trim()
  if (plain(t) === plain(r)) return 0.97
  // Token-overlap similarity so real-world variants match (e.g. "nasi goreng
  // ayam" -> "nasi goreng"). Guarded: at most one target token may be missing
  // from the reference and Jaccard must clear 0.5, so unrelated dishes that
  // merely share a word (e.g. "roti") never match.
  const tTokens = new Set(t.split(' ').filter((w) => w.length > 2))
  const rTokens = new Set(r.split(' ').filter((w) => w.length > 2))
  if (tTokens.size === 0 || rTokens.size === 0) return 0
  let overlap = 0
  for (const tok of tTokens) if (rTokens.has(tok)) overlap++
  let missing = 0
  for (const tok of tTokens) if (!rTokens.has(tok)) missing++
  const jaccard = overlap / (tTokens.size + rTokens.size - overlap)
  if (missing > 1 || jaccard < 0.5) return 0
  return Math.round((0.6 + jaccard * 0.35) * 100) / 100
}

interface DishRefRow {
  id: string
  food_name: string
  aliases: string[] | null
  estimation_method: string | null
  external_id?: string
  source_name?: string | null
  verification_status?: string
  serving_weight_g?: number | null
  name_en?: string | null
  name_ms?: string | null
  kcal_per_100g: number | null
  carbs_per_100g: number | null
  sugar_per_100g: number | null
  sodium_per_100g: number | null
  protein_per_100g: number | null
  fat_per_100g: number | null
  satfat_per_100g: number | null
  free_sugar_per_100g: number | null
  fibre_per_100g: number | null
  /** Raw ingredient composition: [{"name":"rice_cooked","raw_g":200},...] —
   *  present on recipe-estimate rows; enables hybrid recipe-based sugar. */
  recipe?: Array<{ name: string; raw_g: number }> | null
}

const REF_COLUMNS = '*' // compatible with pre-0006 schema as well

const rowToResult = (row: DishRefRow): LookupResult => ({
  per100g: {
    kcal: row.kcal_per_100g,
    carbs: row.carbs_per_100g,
    sugar: row.sugar_per_100g,
    sodium: row.sodium_per_100g,
    protein: row.protein_per_100g,
    fat: row.fat_per_100g,
    satfat: row.satfat_per_100g,
    freeSugar: row.free_sugar_per_100g,
    fibre: row.fibre_per_100g,
  },
  source: `${row.food_name} (${row.external_id?.startsWith('hawker:') ? 'Singapore regional reference' : row.estimation_method === 'published'
    ? 'published reference'
    : row.estimation_method === 'recipe-estimate'
      ? 'recipe-based estimate'
      : row.estimation_method === 'converted'
        ? 'regional reference'
        : 'reviewed reference; method unspecified'})${row.source_name ? ` — ${row.source_name}` : ''}`,
  kind: 'myfcd',
  prepared: true, // regional rows describe the whole prepared dish
})

/**
 * Look for a verified regional WHOLE-DISH reference matching the dish name or
 * its aliases. Only rows with a similarity ≥ 0.5 are considered; the scanner
 * uses the best one and the matching components are then excluded.
 */
async function loadRegionalReferences(supabase: ReturnType<typeof createClient>): Promise<DishRefRow[]> {
  const rows: DishRefRow[] = []
  for (let offset = 0; offset < 10000; offset += 500) {
    const { data, error } = await supabase.from('food_reference').select(REF_COLUMNS)
      .eq('verification_status', 'verified').order('id').range(offset, offset + 499)
    if (error) { console.error('[REF-ERR]', error.code, error.message); break }
    rows.push(...((data ?? []) as DishRefRow[]))
    if (!data || data.length < 500) break
  }
  // Never allow directly AI-invented estimates into live reference matching.
  const eligible = rows.filter(r => r.estimation_method !== 'ai-unverified' || r.external_id?.startsWith('hawker:') || r.external_id?.startsWith('myfcd:'))
  console.log(`[DISH] verified rows=${rows.length}, eligible=${eligible.length}`)
  return eligible
}
function regionalDishLookup(rows: DishRefRow[], names: string[]): { result: LookupResult; matchedName: string; row: DishRefRow; matchedVia: string } | null {
  const targets: string[] = []
  for (const n of names) {
    targets.push(n)
    const alias = findDishAlias(n)
    if (alias) targets.push(...alias.entry.preferredRef)
  }
  let best: { row: DishRefRow; score: number; target: string } | null = null
  for (const row of rows) {
    const refNames = [row.food_name, row.name_en, row.name_ms, ...(Array.isArray(row.aliases) ? row.aliases : [])].filter((n): n is string => typeof n === 'string' && !!n)
    for (const target of targets) for (const ref of refNames) {
      const similarity = refSimilarity(target, ref)
      if (!similarity) continue
      const quality = row.estimation_method === 'recipe-estimate' ? 0.75 : 1
      const score = similarity * quality
      if (!best || score > best.score) best = { row, score, target }
    }
  }
  if (!best) return null
  console.log(`[MATCH] regional ${best.row.food_name} via ${best.target}`)
  return { result: rowToResult(best.row), matchedName: best.row.food_name, row: best.row, matchedVia: best.target }
}

// ---------------------------------------------------------------------------
// USDA FoodData Central (fallback)
// ---------------------------------------------------------------------------
const USDA_DATA_TYPES = ['Foundation', 'SR Legacy', 'Survey (FNDDS)']
// Foundation/SR Legacy/Survey only — Branded rows are excluded upstream by the
// dataType filter; the AI suitability gate catches the rest.

const NUTRIENT_IDS: Record<number, keyof IngredientNutrients> = {
  1008: 'kcal',
  1005: 'carbs',
  1063: 'sugar',
  2000: 'sugar',
  1093: 'sodium',
  1003: 'protein',
  1004: 'fat',
  1258: 'satfat',
  1298: 'transfat',
  1253: 'dietChol',
  1079: 'fibre',
}

interface UsdaFood {
  description: string
  dataType: string
  foodNutrients: Array<{
    nutrientId: number
    nutrientName: string
    unitName: string
    value: number
  }>
}

function nutrientsFromUsdaFood(food: UsdaFood): IngredientNutrients {
  const per100g = emptyNutrients()
  for (const n of food.foodNutrients ?? []) {
    if (n.nutrientId === 1062) continue
    const key = NUTRIENT_IDS[n.nutrientId]
    const unit = n.unitName?.toLowerCase()
    if (key && typeof n.value === 'number' && Number.isFinite(n.value) && n.value >= 0 && (key === 'kcal' ? unit === 'kcal' : key === 'sodium' ? unit === 'mg' : unit === 'g')) {
      if (per100g[key] === null) per100g[key] = n.value
    }
  }
  if (per100g.kcal === null) {
    for (const n of food.foodNutrients ?? []) {
      if (n.nutrientId === 1062 && typeof n.value === 'number' && n.unitName?.toUpperCase() === 'KJ') {
        per100g.kcal = Math.round((n.value / 4.184) * 10) / 10
        break
      }
    }
  }
  // Last resort: approximate energy from macros when the reference has
  // carbs/protein/fat but no energy row (4/4/9 kcal per gram).
  if (per100g.kcal === null && per100g.carbs !== null && per100g.protein !== null && per100g.fat !== null) {
    per100g.kcal = Math.round(per100g.carbs * 4 + per100g.protein * 4 + per100g.fat * 9)
  }
  if (per100g.kcal === null && per100g.carbs !== null && per100g.protein !== null && per100g.fat !== null) per100g.kcal = Math.round(4 * per100g.carbs + 4 * per100g.protein + 9 * per100g.fat)
  return per100g
}

async function usdaSearchOnce(
  apiKey: string,
  query: string,
): Promise<{ foods: UsdaFood[]; hits: number; status: number; body?: string }> {
  const url = new URL(USDA_SEARCH_URL)
  url.searchParams.set('api_key', apiKey)
  const res = await fetch(url.toString(), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, dataType: USDA_DATA_TYPES, pageSize: 50 }),
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    return { foods: [], hits: 0, status: res.status, body }
  }
  const data = await res.json()
  return { foods: data.foods ?? [], hits: data.totalHits ?? 0, status: 200 }
}

// Preparation states that make a candidate nutritionally wrong for a plain
// food request (verified live: 'apple' ranked "Apple, candied" first).
const BAD_PREPARATION = [
  'candied', 'dehydrated', 'powder', 'dried', 'benedict', 'creamed',
  'deviled', 'pickled', 'glazed', 'sweetened', 'baby', 'fried pie',
  'flavored', 'flavoured', 'drink', 'juice cocktail', 'pie filling',
  // Dry/uncooked forms carry 2-4x the energy of cooked equivalents —
  // applying them to vision-estimated cooked weights inflated totals.
  'dry', 'uncooked', 'unprepared', 'instant',
]

/**
 * Rank USDA candidates: prefer (1) no mismatched preparation words,
 * (2) all target tokens present, (3) generic over specific (shortest
 * description). Verified live: "Apple, raw" beats "Apple, candied".
 */
function rankCandidates(foods: UsdaFood[], target: string): UsdaFood[] {
  const tl = normalizeName(target)
  const words = normalizeName(target).split(' ').map(singularise)
  const rejected = ['cracker','crackers','enchilada','cookie','candy','juice','pie','cake','chips','flavored','flavoured','baby food','tortilla','snack','dry mix','sauce mix']
  const ranked = foods.flatMap(food => {
    const d = normalizeName(food.description)
    if (BAD_PREPARATION.some(b => d.includes(b) && !tl.includes(b))) return []
    if (rejected.some(b => d.includes(b) && !tl.includes(b))) return []
    // Majority token match (not all): 'rice curry' still matches
    // 'Rice, white, steamed' on the rice token — strict all-token matching
    // was rejecting valid single-component matches for multi-word queries.
    const dWords = d.split(' ').map(singularise)
    const matchedTokens = words.filter(w => dWords.includes(w)).length
    if (matchedTokens < Math.ceil(words.length / 2)) return []
    // Raw fruit must not match preparations or mixed foods.
    if (/\b(apple|banana|orange|mango|papaya|watermelon)\b/.test(tl) && !/\b(juice|dried|cooked|fried|sauce|salad)\b/.test(tl) && /\b(cooked|fried|sauce|salad|baked|canned|sweetened|dried|juice)\b/.test(d)) return []
    if (tl.includes('paratha') && /\b(stuffed|egg|potato|sweet)\b/.test(d) && !/\b(stuffed|egg|potato|sweet)\b/.test(tl)) return []
    if (tl.includes('cooked') && /\b(raw|uncooked|dry)\b/.test(d)) return []
    const nutrition = nutrientsFromUsdaFood(food)
    if (!Object.values(nutrition).some(v => v !== null)) return []
    const score = (d === tl ? 100 : 0) + (d.startsWith(tl) ? 20 : 0) + (/\braw\b/.test(d) && /\braw\b/.test(tl) ? 15 : 0) + (food.dataType === 'SR Legacy' ? 5 : 0) - d.length/100
    return [{food, score}]
  })
  return ranked.sort((a,b)=>b.score-a.score).map(x=>x.food)
}

const MS_TO_EN: Record<string, string> = {
  nasi: 'rice', beras: 'rice', pulut: 'glutinous rice',
  ayam: 'chicken', daging: 'beef', kambing: 'goat meat', lembu: 'beef',
  ikan: 'fish', udang: 'shrimp', sotong: 'squid',
  telur: 'egg', santan: 'coconut milk',
  sambal: 'chili sauce', cili: 'chili pepper', cabai: 'chili pepper',
  kacang: 'peanut', timun: 'cucumber', sayur: 'vegetable',
  kangkung: 'water spinach', bayam: 'spinach',
  taugeh: 'bean sprouts', tauge: 'bean sprouts',
  mee: 'noodle', mi: 'noodle', bihun: 'rice vermicelli',
  kuetiau: 'rice noodle', kwayteow: 'rice noodle',
  kuih: 'cake', kueh: 'cake', goreng: 'fried', rebus: 'boiled',
  bakar: 'grilled', kukus: 'steamed', minyak: 'cooking oil',
  gula: 'sugar', garam: 'salt', kelapa: 'coconut', pisang: 'banana',
  tembikai: 'watermelon', teh: 'tea', kopi: 'coffee', susu: 'milk',
  kuah: 'gravy', gulai: 'curry', kari: 'curry', asam: 'tamarind',
}

// Food synonyms for automatic retry: culinary equivalents only — no
// nutritionally inappropriate substitutions (crackers ≠ flatbread etc.).
const FOOD_SYNONYMS: Record<string, string[]> = {
  cabbage: ['green cabbage', 'chinese cabbage cooked', 'cabbage cooked'],
  cauliflower: ['cauliflower cooked'],
  eggplant: ['aubergine cooked'],
  prawn: ['shrimp cooked', 'shrimp'],
  shrimp: ['prawns cooked'],
  cockle: ['clams cooked'],
  cuttlefish: ['squid cooked'],
  'bean sprout': ['mung bean sprouts'],
  sprout: ['mung bean sprouts'],
  sawi: ['chinese cabbage cooked'],
  'chye sim': ['chinese cabbage cooked'],
  dhal: ['lentil curry', 'lentils cooked'],
  lentil: ['lentils cooked'],
  flatbread: ['paratha', 'naan bread'],
  sambal: ['chili paste', 'chili sauce'],
  anchovy: ['anchovies cooked'],
  mackerel: ['mackerel cooked', 'fish steak'],
  'white fish': ['fish fillet cooked', 'fish steamed'],
  squid: ['squid cooked', 'calamari'],
  kangkung: ['water spinach cooked'],
  spinach: ['spinach cooked'],
  broccoli: ['broccoli cooked'],
  carrot: ['carrots cooked'],
  'sweet potato': ['sweet potato boiled'],
}

function expandSynonyms(name: string): string[] {
  const lower = normalizeName(name)
  const out: string[] = []
  for (const [word, syns] of Object.entries(FOOD_SYNONYMS)) {
    // Word-boundary, plural-aware. String.raw keeps \b as backslash-b.
    const re = new RegExp(String.raw`\b${word}s?\b`, 'i')
    if (re.test(lower)) out.push(...syns)
  }
  return [...new Set(out)]
}

function usdaQueryVariants(name: string): string[] {
  const lower = normalizeName(name)
  const alias = findDishAlias(lower)
  if (alias) return [...new Set(alias.entry.usda)]
  const translated = lower.split(' ').map(w => MS_TO_EN[w] ?? w).join(' ')
  const cleaned = translated.replace(/\b(fresh|whole|sliced|diced|medium|large|small|piece|pieces|red|green)\b/g, '').replace(/\s+/g,' ').trim()
  if (/^(?:raw )?(?:apple|apples)(?: raw)?$/.test(cleaned)) return ['apple raw', 'apple']
  if (/^(?:raw )?(?:banana|bananas)(?: raw)?$/.test(cleaned)) return ['banana raw', 'banana']
  if (/^(?:plain )?(?:cooked )?(?:white )?rice(?: cooked)?$/.test(cleaned)) return ['rice white cooked', 'rice cooked']
  if (/^(?:hard )?(?:boiled egg|egg boiled|hard boiled egg)$/.test(cleaned)) return ['egg hard boiled','egg cooked hard boiled']
  if (/^fried egg$/.test(cleaned)) return ['egg fried', 'fried egg']
  if (/^scrambled egg$/.test(cleaned)) return ['egg scrambled', 'scrambled eggs']
  if (/^omelette$/.test(cleaned)) return ['omelette']
  if (/\b(dhal|dal|dahl)\b/.test(lower)) return ['lentil curry','lentils cooked']
  if (/\bsambal\b/.test(lower)) return ['sambal']
  if (/\b(curry|kari)\b/.test(lower) && /\b(sauce|gravy|kuah)\b/.test(lower)) return ['curry sauce','curry gravy']
  return [...new Set([cleaned, translated, lower])].filter(q=>q.length>=3)
}

// ---------------------------------------------------------------------------
// AI suitability gate: used ONLY for ambiguous/composite candidates.
// Simple foods (apple, banana, egg, rice...) with an exact-ish candidate skip
// verification entirely — no AI cost, no false rejections.
// ---------------------------------------------------------------------------
function isExactMatch(target: string, candidate: string): boolean {
  return rankCandidates([{description:candidate,dataType:'SR Legacy',foodNutrients:[{nutrientId:1008,nutrientName:'Energy',unitName:'KCAL',value:1}]}], target).length > 0
}

const verifySystem = `You verify whether a candidate nutrition-database food is a suitable reference for an actual food item.
Answer ONLY with JSON: {"suitable":true|false,"reason":"<short>"}
Unsuitable when: different food category (crackers vs flatbread; enchilada sauce vs chili sambal), candy/dessert vs staple, drink vs food, raw vs prepared when it matters nutritionally, or the match exists only because words overlap.`

async function verifySuitability(
  target: string,
  candidate: string,
  candidateKind: string,
): Promise<{ suitable: boolean; reason: string }> {
  // Obvious exact matches skip the AI call entirely.
  if (isExactMatch(target, candidate)) {
    console.log(`[VERIFY] "${candidate}" for "${target}" -> OK (exact match, no AI call)`)
    return { suitable: true, reason: 'exact match' }
  }
  try {
    const content = await ilmuTextComplete(
      verifySystem,
      `Food item: "${target}"\nCandidate reference: "${candidate}" (${candidateKind})\nIs the candidate a suitable nutrition reference for the food item?`,
    )
    const parsed = JSON.parse(content) as { suitable?: boolean; reason?: string }
    const suitable = parsed.suitable === true
    console.log(`[VERIFY] "${candidate}" for "${target}" -> ${suitable ? 'OK' : 'REJECT'} (${parsed.reason ?? ''})`)
    return { suitable, reason: parsed.reason ?? '' }
  } catch (err) {
    console.warn('[VERIFY-ERR] suitability unavailable')
    return { suitable: false, reason: 'candidate could not be validated' }
  }
}

// ---------------------------------------------------------------------------
// USDA component lookup with the suitability gate
// ---------------------------------------------------------------------------
async function usdaLookup(
  ingredientName: string,
  doVerify: boolean,
): Promise<LookupResult | null> {
  const apiKey = Deno.env.get('USDA_API_KEY')
  if (!apiKey) {
    console.error('[USDA-ERR] USDA_API_KEY secret is not configured')
    throw new Error('USDA_LOOKUP_ERROR: missing USDA_API_KEY')
  }

  // Retry chain: direct variants first, then culinary synonyms for unmatched
  // words (cabbage -> "green cabbage", dhal -> "lentil curry", ...).
  const queries = usdaQueryVariants(ingredientName)
  const synonymQueries = expandSynonyms(ingredientName).filter((s) => !queries.includes(s))
  const allQueries = [...queries, ...synonymQueries].slice(0, 8)
  if (allQueries.length === 0) {
    console.log(`[NO-MATCH] "${ingredientName}" (no usable search terms)`)
    return null
  }

  for (const q of allQueries) {
    const key = cacheKey('usda', `${ingredientName}|${q}`)
    const cached = cacheGet(key)
    if (cached) return cached
    const { foods, hits, status } = await usdaSearchOnce(apiKey, q)
    console.log(`[USDA] query=${q} status=${status} hits=${hits}`)
    if (status !== 200) throw new Error(`USDA_LOOKUP_ERROR: HTTP ${status}`)
    for (const food of rankCandidates(foods,q).slice(0,4)) {
      const originalMatch = isExactMatch(ingredientName, food.description)
      // Known simple foods and explicit equivalent query variants do not need
      // a second paid AI request; ambiguous composite foods require validation.
      // const canonical = /^(apple raw|apple|banana raw|banana|rice white cooked|rice cooked|egg hard boiled|egg cooked hard boiled|paratha|parotta|egg paratha|lentil curry|sambal|curry sauce|curry gravy)$/.test(q)
      if (q === 'lentils cooked' && /dhal|dal|dahl/i.test(ingredientName)) continue
      if (doVerify && !originalMatch) {
        const suitability = await verifySuitability(ingredientName, food.description, `USDA ${food.dataType}`)
        if (!suitability.suitable) continue
      }
      const result: LookupResult = { per100g: nutrientsFromUsdaFood(food), source: `${food.description} (USDA ${food.dataType})`, kind: 'usda', prepared: true }
      cacheSet(key,result)
      console.log(`[MATCH] ${ingredientName} -> ${food.description}`)
      return result
    }
  }
  console.log(`[NO-MATCH] ${ingredientName}`)
  return null
}

// ---------------------------------------------------------------------------
// Preparation adjustments (standard retention factors, not fabricated data).
// ---------------------------------------------------------------------------
function gramsFor(ing: {
  estimated_grams: number | null
  portion_description: string
}): number | null {
  if (
    typeof ing.estimated_grams === 'number' &&
    Number.isFinite(ing.estimated_grams) &&
    ing.estimated_grams > 0 &&
    ing.estimated_grams < 5000
  ) {
    return ing.estimated_grams
  }
  const m = /(\d{1,4}(?:\.\d+)?)\s*g\b/.exec(ing.portion_description)
  if (m) {
    const grams = Number(m[1])
    if (grams > 0 && grams < 5000) return grams
  }
  return null // never invent a weight to force a number
}

// ---------------------------------------------------------------------------
// Confidence: match quality × portion certainty × data completeness.
// Not simply the count of matched ingredients.
// ---------------------------------------------------------------------------
function computeConfidence(
  items: Array<{
    matchQuality: number // 0..1 (whole-dish=0.95, myfcd=0.85, usda+verify=0.7, usda-unverified=0.55)
    grams: number | null // null when portion unknown
    portionConfidence: number // from vision: high=1, medium=0.7, low=0.4
    matchedNutrients: number // of 8
  }>,
  apiErrorCount: number,
  unmatchedCount: number,
  totalCount: number,
): { level: 'low' | 'medium' | 'high'; score: number; factors: string } {
  if (totalCount === 0) return { level: 'low', score: 0, factors: 'no components detected' }
  const completenessWeighted =
    items.reduce((acc, it) => acc + it.matchQuality, 0) / totalCount
  const portionCertainty =
    items.reduce((acc, it) => acc + (it.grams === null ? 0.2 : it.portionConfidence), 0) /
    totalCount
  const dataCompleteness =
    items.reduce((acc, it) => acc + Math.min(1, it.matchedNutrients / 11), 0) / totalCount
  const coverage = Math.min(matchedShare(totalCount, unmatchedCount, apiErrorCount), items.filter(it=>it.grams!==null && it.matchedNutrients>0).length/totalCount)

  const score =
    0.4 * completenessWeighted +
    0.25 * portionCertainty +
    0.2 * dataCompleteness +
    0.15 * coverage -
    (apiErrorCount > 0 ? 0.15 : 0)

  const final = Math.max(0, Math.min(1, score))
  const level = coverage < 1 ? 'low' : final >= 0.75 ? 'high' : final >= 0.5 ? 'medium' : 'low'
  return {
    level,
    score: Math.round(final * 100) / 100,
    factors: `match quality ${(completenessWeighted * 100).toFixed(0)}%, portion certainty ${(portionCertainty * 100).toFixed(0)}%, data completeness ${(dataCompleteness * 100).toFixed(0)}%, coverage ${(coverage * 100).toFixed(0)}%`,
  }
}

function matchedShare(total: number, unmatched: number, apiErrors: number): number {
  if (total === 0) return 0
  return Math.max(0, (total - unmatched - apiErrors) / total)
}

// Portion certainty: AI-generated weights are never fully certain — visual
// estimation caps at 0.85. An explicit "NNN g" from the user (or description)
// is more trustworthy (0.9).
const portionConfidenceFrom = (c: string, explicitGrams: boolean): number =>
  explicitGrams ? 0.9 : c === 'high' ? 0.85 : c === 'medium' ? 0.65 : 0.35


// ---------------------------------------------------------------------------
// Open Food Facts (free, keyless) — barcode lookup and product search for
// branded packaged products. Values are manufacturer-declared.
// ---------------------------------------------------------------------------
const OFF_SEARCH_URL = 'https://world.openfoodfacts.org/cgi/search.pl'
const OFF_BARCODE_URL = 'https://world.openfoodfacts.org/api/v2/product'

interface OffProduct {
  product_name?: string
  brands?: string
  serving_quantity?: number | string
  serving_size?: string
  quantity?: string
  /** Free-text ingredient list from the label, when present. */
  ingredients_text?: string
  nutriments?: Record<string, number | string | undefined>
}

/** OFF nutrient field -> Sihatkah per-100g/ml keys. OFF stores per-100g as
 *  *_100g and per-serving as *_serving. */
function offNutrients(p: OffProduct): IngredientNutrients & { perServing?: IngredientNutrients; servingG: number | null; basis: '100g' | 'serving' } {
  const n = p.nutriments ?? {}
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const per100: IngredientNutrients = {
    kcal: num(n['energy-kcal_100g'])
      ?? (num(n['energy-kj_100g']) !== null ? Math.round(((num(n['energy-kj_100g']) as number) / 4.184) * 10) / 10 : null)
      ?? (num(n['energy_100g']) !== null ? Math.round(((num(n['energy_100g']) as number) / 4.184) * 10) / 10 : null),
    carbs: num(n['carbohydrates_100g']),
    sugar: num(n['sugars_100g']),
    addedSugar: num(n['added-sugars_100g']),
    freeSugar: null,
    sodium: num(n['sodium_100g']) !== null
      ? Math.round(((num(n['sodium_100g']) as number) * 1000) * 10) / 10
      : num(n['salt_100g']) !== null
        ? Math.round(((num(n['salt_100g']) as number) * 1000 / 2.54) * 10) / 10
        : null,
    protein: num(n['proteins_100g']),
    fat: num(n['fat_100g']),
    satfat: num(n['saturated-fat_100g']),
    transfat: num(n['trans-fat_100g']),
    // OFF cholesterol_100g is already in mg — do not multiply.
    dietChol: num(n['cholesterol_100g']),
    fibre: num(n['fiber_100g']),
  }
  const perServing: IngredientNutrients = {
    kcal: num(n['energy-kcal_serving'])
      ?? (num(n['energy-kj_serving']) !== null ? Math.round(((num(n['energy-kj_serving']) as number) / 4.184) * 10) / 10 : null),
    carbs: num(n['carbohydrates_serving']),
    sugar: num(n['sugars_serving']),
    addedSugar: num(n['added-sugars_serving']),
    freeSugar: null,
    sodium: num(n['sodium_serving']) !== null
      ? Math.round(((num(n['sodium_serving']) as number) * 1000) * 10) / 10
      : num(n['salt_serving']) !== null
        ? Math.round(((num(n['salt_serving']) as number) * 1000 / 2.54) * 10) / 10
        : null,
    protein: num(n['proteins_serving']),
    fat: num(n['fat_serving']),
    satfat: num(n['saturated-fat_serving']),
    transfat: num(n['trans-fat_serving']),
    dietChol: num(n['cholesterol_serving']),
    fibre: num(n['fiber_serving']),
  }
  const sq = typeof p.serving_quantity === 'string' ? parseFloat(p.serving_quantity) : p.serving_quantity
  return {
    per100: per100,
    perServing: perServing,
    servingG: num(sq),
    basis: perServing.kcal !== null ? 'serving' : '100g',
  }
}

async function offBarcodeLookup(barcode: string): Promise<{ product: OffProduct; name: string } | null> {
  const url = `${OFF_BARCODE_URL}/${encodeURIComponent(barcode)}.json`
  const res = await fetch(url, { headers: { 'User-Agent': 'Sihatkah/1.0 (health tracking app)' } })
  if (!res.ok) {
    console.error('[OFF] barcode lookup failed:', res.status)
    return null
  }
  const data = await res.json()
  if (data.status !== 1 || !data.product) return null
  const p = data.product as OffProduct
  return { product: p, name: `${p.product_name ?? 'Product'}${p.brands ? ' — ' + p.brands : ''}` }
}

async function offSearch(query: string): Promise<{ product: OffProduct; name: string } | null> {
  const url = new URL(OFF_SEARCH_URL)
  url.searchParams.set('search_terms', query)
  url.searchParams.set('search_simple', '1')
  url.searchParams.set('action', 'process')
  url.searchParams.set('json', '1')
  url.searchParams.set('page_size', '3')
  const res = await fetch(url.toString(), { headers: { 'User-Agent': 'Sihatkah/1.0 (health tracking app)' } })
  if (!res.ok) {
    console.error('[OFF] search failed:', res.status)
    return null
  }
  const data = await res.json()
  const p = data.products?.[0]
  if (!p) return null
  return { product: p as OffProduct, name: `${p.product_name ?? 'Product'}${p.brands ? ' — ' + p.brands : ''}` }
}

// ---------------------------------------------------------------------------
// Main handler
// ---------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer '))
    return json({ error: 'Missing authorization header' }, 401)
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Invalid or expired session' }, 401)
  if (rateLimited(user.id))
    return json({ error: 'Too many analyses. Please wait a few minutes and try again.' }, 429)

  let body: {
    image?: string
    consent?: boolean
    answers?: Record<string, string> | null
    ingredients?: Array<{
      name: string
      portion_description: string
      estimated_grams: number | null
    }> | null
    foodName?: string | null
    skipVision?: boolean
    /** Manual USDA references picked by the user for unmatched ingredients. */
    pickedRefs?: Record<
      string,
      { description: string; dataType: string; per100g: IngredientNutrients }
    > | null
    mode?: 'analyse' | 'search' | 'barcode'
    query?: string
    barcode?: string
  }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  // --- Manual ingredient search mode (no ILMU credits) ---
  if (body.mode === 'search') {
    const q = (body.query ?? '').trim().slice(0,160)
    if (q.length < 2) return json({ results: [] })
    try {
      const refs = await loadRegionalReferences(supabase)
      const regional = regionalDishLookup(refs,[q])
      const ref = regional?.result ?? await usdaLookup(q,false)
      return json({results: ref ? [{description:ref.source,dataType:ref.kind,per100g:ref.per100g}] : [], matched:!!ref})
    } catch (err) {
      console.error('[SEARCH-ERR]', err instanceof Error ? err.message : 'lookup failed')
      return json({error:'Reference search failed. Check the nutrition provider configuration.'},502)
    }
  }

  // --- Barcode lookup mode (no ILMU credits; manufacturer-declared data) ---
  // NOTE: must run BEFORE any image/consent validation — barcode lookups send
  // no image. If a deployed version fails here with "Image must be…" or
  // "User consent required", the deployment is stale: redeploy this function.
  if (body.mode === 'barcode') {
    // Preserve as string (leading zeros are significant in EAN/UPC).
    const code = String(body.barcode ?? '').trim()
    // GS1 check digit validation for EAN-13/EAN-8/UPC-A.
    const digits = code.split('').map(Number)
    const validLength = [8, 12, 13].includes(code.length) && digits.every((d) => Number.isInteger(d) && d >= 0 && d <= 9)
    let checkDigitOk = true
    if (validLength) {
      const bodyDigits = digits.slice(0, -1)
      const provided = digits[digits.length - 1]
      // GS1: weight 3 on odd positions from the right (excluding check digit).
      let sum = 0
      for (let i = 0; i < bodyDigits.length; i++) {
        sum += bodyDigits[bodyDigits.length - 1 - i] * (i % 2 === 0 ? 3 : 1)
      }
      checkDigitOk = (10 - (sum % 10)) % 10 === provided
    }
    if (!validLength || !checkDigitOk) {
      console.log('[OFF] invalid barcode:', code, '| checkDigitOk:', checkDigitOk)
      return json({ error: 'That barcode number is not valid. Check the digits and try again, or search by product name.' }, 400)
    }
    try {
      let hit = await offBarcodeLookup(code)
      if (!hit) {
        // Direct v2 lookup miss (some products only indexed via search).
        hit = await offSearch(code)
      }
      if (!hit) {
        console.log('[OFF] barcode not found:', code)
        return json({ found: false, error: 'Product not found in the Open Food Facts database. Try product name search or manual entry.' })
      }
      const n = offNutrients(hit.product)
      // Nutrient completeness: how many of the core 8 nutrients the product
      // declares. If most are missing, the frontend offers label scanning /
      // manual entry instead of showing a wall of Unavailable cards.
      const coreNutrients = [n.kcal, n.carbs, n.sugar, n.protein, n.fat, n.satfat, n.fibre, n.sodium]
      const declared = coreNutrients.filter(v => v !== null).length
      const quantity = hit.product.quantity ?? hit.product.serving_size ?? null
      if (declared < 4) {
        const identityToken = (hit.product.brands ?? '').split(',')[0].trim().toLowerCase()
        const retry = await offSearch(`${hit.product.product_name ?? ''} ${identityToken}`.trim())
        const retryCount = retry
          ? [offNutrients(retry.product).per100.kcal, offNutrients(retry.product).per100.carbs, offNutrients(retry.product).per100.sugar, offNutrients(retry.product).per100.protein, offNutrients(retry.product).per100.fat, offNutrients(retry.product).per100.satfat, offNutrients(retry.product).per100.fibre, offNutrients(retry.product).per100.sodium].filter(v => v !== null).length
          : 0
        const sameIdentity = retry && (retry.product.brands ?? '').toLowerCase().includes(identityToken)
        if (sameIdentity && retryCount > declared) {
          hit = retry
          partialNotes.push('Nutrition retrieved from a better-documented variant of the same product')
        } else if (retry && retryCount <= declared) {
          partialNotes.push('Product nutrition is incomplete on Open Food Facts — values shown are whatever the manufacturer declared')
        }
      }
      // Closest-likely fallback for common Malaysian brands: when the exact
      // barcode product still lacks nutrition, offer the closest OFF match of
      // the same brand with a confidence note.
      const MALAYSIAN_BRANDS = /(maggi|mamee|lay'?s| Twisties|chek hup|ah huat|koka|ikan|sin kung|yit foon|nippon|julie'?s|bingka|hup seng|khong guan|sing kung|ayam brand|axiom|nugget|silverbird|lobo|prima|sungei|tean|glass|fruit tree|f&n|f n|yeo'?s|marigold|pepsico|coca cola)/i
      const nFinalPre = offNutrients(hit.product)
      const declaredPre = [nFinalPre.kcal, nFinalPre.carbs, nFinalPre.sugar, nFinalPre.protein, nFinalPre.fat, nFinalPre.satfat, nFinalPre.fibre, nFinalPre.sodium].filter(v => v !== null).length
      if (declaredPre < 3) {
        const brandToken = (hit.product.brands ?? hit.name ?? '').split(/[—–-]/)[0].trim()
        const brandRetry = await offSearch(brandToken)
        const nRetry = brandRetry ? offNutrients(brandRetry.product) : null
        const retryDeclared = nRetry ? [nRetry.kcal, nRetry.carbs, nRetry.sugar, nRetry.protein, nRetry.fat, nRetry.satfat, nRetry.fibre, nRetry.sodium].filter(v => v !== null).length : 0
        if (brandRetry && retryDeclared > declaredPre) {
          hit = brandRetry
          partialNotes.push(`Closest likely match from the same brand/product search — confirm the variant (flavour, pack size) matches yours; nutrition may differ from your exact product`)
        }
      }
      const nFinal = offNutrients(hit.product)
      const declaredFinal = [nFinal.per100.kcal, nFinal.per100.carbs, nFinal.per100.sugar, nFinal.per100.protein, nFinal.per100.fat, nFinal.per100.satfat, nFinal.per100.fibre, nFinal.per100.sodium].filter(v => v !== null).length
      const fullName = (hit.product.product_name ?? hit.name ?? '').toLowerCase()
      const clarificationQuestions: string[] = []
      if (/instant noodle|maggi|ramen|mi segera|curry|tom yam|asam laksa/.test(fullName)) {
        clarificationQuestions.push(
          'How many packets did you consume?',
          'Did you use the entire seasoning packet?',
          'How much of the soup did you consume?',
          'Were eggs, vegetables or other ingredients added?',
        )
      } else if (/chocolate|candy|bar/.test(fullName)) {
        clarificationQuestions.push(
          'How many pieces or grams did you consume?',
          'Did you consume the entire bar?',
        )
      } else if (/beverage|drink|juice|tea|coffee|bottle|can/.test(fullName)) {
        clarificationQuestions.push(
          'How many millilitres did you consume?',
          'Was it the whole bottle or can?',
        )
      }
      return json({
        found: true,
        name: hit.name,
        brand: hit.product.brands ?? null,
        productName: hit.product.product_name ?? null,
        packageQuantity: quantity,
        ingredientsText: (hit.product.ingredients_text ?? null),
        nutrientsDeclared: declaredFinal,
        incompleteNutrition: declaredFinal < 4,
        clarificationQuestions,
        servingBasis: n.basis,
        servingG: n.servingG,
        per100: n.per100,
        perServing: n.perServing,
        provenance: 'manufacturer',
        source: hit.name + ' (Open Food Facts - manufacturer-declared)',
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes('fetch failed') || msg.includes('network')) {
        console.error('[OFF] network error:', msg)
        return json({ error: 'Network error. Check your connection and try again.' }, 503)
      }
      console.error('[OFF] barcode exception:', msg)
      return json({ error: 'Barcode lookup failed. Try searching the product name, or photograph the nutrition label.' }, 502)
    }
  }

  if (body.skipVision && (!Array.isArray(body.ingredients) || !body.ingredients.length || body.ingredients.length > 20)) return json({error:'Provide 1–20 food components.'},400)
  if (body.consent !== true)
    return json({ error: 'User consent required for image processing' }, 403)
  if (!body.skipVision && (!body.image || !/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(body.image))) {
    return json({ error: 'Image must be a base64 PNG/JPEG/WebP data URI' }, 400)
  }
  if (body.image && body.image.length > (20 * 1024 * 1024 * 4) / 3)
    return json({ error: 'Image too large' }, 413)

  try {
    // ---- Step 1: vision identification (or refinement) ----
    let vision: VisionResult
    if (body.skipVision && body.ingredients?.length) {
      vision = {
        food_name: body.foodName ?? 'Meal',
        serving_label: 'as edited',
        ingredients: body.ingredients.map((i) => ({
          name: i.name,
          portion_description: i.portion_description ?? 'as served',
          estimated_grams: i.estimated_grams ?? null,
          confidence: 'high' as const,
        })),
        cooking_method: 'unknown',
        questions: [],
      }
    } else {
      vision = await callIlmuVision(body.image!, body.answers ?? null)
    }

    // ---- Category detection: beverages and packaged snacks use different
    // nutrition sources than prepared meals.
    const foodCategory = vision.food_category ?? 'meal'

    // ---- Beverages: ml-based serving + sweetness/topping questions ----
    if (foodCategory === 'beverage') {
      vision.ingredients = vision.ingredients.map((i) => ({
        ...i,
        // Beverages are ml, not g — record the estimated volume as grams
        // (1 ml ≈ 1 g for drinks) so portion math works unchanged.
        portion_description: i.portion_description.replace(/\bml\b/ig, 'ml (≈g)'),
      }))
      if (!vision.questions.some((q) => /sweet|sugar level|topping|cup size|size/i.test(q))) {
        vision.questions.push(
          'What cup size did you consume (small/medium/large, or ml)?',
          'What sweetness level (0%/25%/50%/100%)? Note: 0% sweetness still contains some sugar from milk and toppings.',
          'Any toppings (pearls, jelly, red bean)?',
        )
      }
    }

    // ---- Step 2a: packaged product -> Open Food Facts (manufacturer data) ----
    if (foodCategory === 'packaged_snack') {
      const searchName = vision.product_name || vision.food_name
      const barcodeMatch = /barcode:(\d+)/.exec(vision.product_name ?? '')
      let hit = barcodeMatch ? await offBarcodeLookup(barcodeMatch[1]) : null
      if (!hit) hit = await offSearch(searchName)
      if (hit) {
        // Nutrient completeness: if the product declares fewer than half of
        // the core 8 nutrients, search OFF for a better-documented variant of
        // the SAME product identity (brand + name) before returning. Never
        // accept a merely similar product.
        const coreCount = (prod: OffProduct) =>
          offNutrients(prod).per100 ? [offNutrients(prod).per100.kcal, offNutrients(prod).per100.carbs, offNutrients(prod).per100.sugar, offNutrients(prod).per100.protein, offNutrients(prod).per100.fat, offNutrients(prod).per100.satfat, offNutrients(prod).per100.fibre, offNutrients(prod).per100.sodium].filter(v => v !== null).length : 0
        if (coreCount(hit.product) < 4) {
          const identityToken = (hit.product.brands ?? '').split(',')[0].trim().toLowerCase()
          const retry = await offSearch(`${hit.product.product_name ?? ''} ${identityToken}`.trim())
          const retryDeclared = retry ? coreCount(retry.product) : 0
          const sameIdentity = retry && (retry.product.brands ?? '').toLowerCase().includes(identityToken)
          if (sameIdentity && retryDeclared > coreCount(hit.product)) {
            hit = retry
            partialNotes.push('Nutrition retrieved from a better-documented variant of the same product')
          }
        }
        const nFinal = offNutrients(hit.product)
        const per100 = nFinal.per100
        const declaredCount = [per100.kcal, per100.carbs, per100.sugar, per100.protein, per100.fat, per100.satfat, per100.fibre, per100.sodium].filter(v => v !== null).length
        // Targeted clarification questions for common packaged categories.
        const fullName = (hit.product.product_name ?? hit.name ?? '').toLowerCase()
        const clarificationQuestions: string[] = []
        if (/instant noodle|maggi|ramen|mi segera|curry|tom yam|asam laksa/.test(fullName)) {
          clarificationQuestions.push(
            'How many packets did you consume?',
            'Did you use the entire seasoning packet?',
            'How much of the soup did you consume?',
            'Were eggs, vegetables or other ingredients added?',
          )
        } else if (/chocolate|candy|bar/.test(fullName)) {
          clarificationQuestions.push(
            'How many pieces or grams did you consume?',
            'Did you consume the entire bar?',
          )
        } else if (/beverage|drink|juice|tea|coffee|bottle|can/.test(fullName)) {
          clarificationQuestions.push(
            'How many millilitres did you consume?',
            'Was it the whole bottle or can?',
          )
        }
        return json({
          foodName: hit.product.product_name || vision.food_name,
          brand: hit.product.brands || vision.brand || null,
          foodCategory: 'packaged_snack',
          servingBasis: n.basis,
          servingGrams: n.servingG,
          servingLabel: hit.product.serving_size || vision.serving_label,
          alternativeNames: [],
          recognitionUncertainty: 'low',
          ingredients: vision.ingredients,
          questions: clarificationQuestions.length > 0 ? clarificationQuestions : ['How much of the package did you consume? (e.g. 1/2 packet, 2 biscuits)'],
          nutritionPerServing: per100,
          perServing: n.perServing,
          sources: [hit.name + ' (Open Food Facts - manufacturer-declared)'],
          itemBreakdown: [{ name: hit.product.product_name || hit.name, weightUsedG: null, source: hit.name + ' (Open Food Facts - manufacturer-declared)', kcalContribution: null, per100g: per100 }],
          matchedIngredients: 1,
          totalIngredients: 1,
          unmatchedIngredients: [],
          apiErrors: [],
          partialNotes: [
            'Manufacturer-declared values. Confirm the amount you actually consumed.',
            ...(declaredCount < 4 ? ['Fewer than half the core nutrients are declared on this product — consider scanning the nutrition label or entering values manually.'] : []),
          ],
          partial: true,
          coverage: 1,
          confidence: { level: 'medium', score: 0.7, factors: 'manufacturer-declared data; consumption amount needs confirmation' },
          uncertainty: 'medium',
          provenance: 'manufacturer',
          disclaimer: 'Values are manufacturer-declared (Open Food Facts). Confirm the consumed amount before saving. Never use in place of medical or dietetic advice.',
          model: ILMU_VISION_MODEL,
        })
      }
      // OFF miss -> fall through to the standard pipeline with a note.
      console.log('[OFF] no product match for', searchName)
    }

    // ---- Step 2: regional whole-dish match (approved references first) ----
    const regionalRows = await loadRegionalReferences(supabase)
    // Match each visible prepared component exactly once. A dish-name alias
    // can be used for the staple ONLY, never for all sauces on its plate.
    const dishMatch = regionalDishLookup(regionalRows, [vision.food_name])
    const accompaniment = /\b(sauce|gravy|sambal|dhal|dal|dahl|soup|broth|kurma|kari|curry)\b/i
    const stapleIndex = vision.ingredients.findIndex(i => !accompaniment.test(i.name) && ((dishMatch && regionalDishLookup(regionalRows,[i.name])?.row.id === dishMatch.row.id) || (/roti canai|roti prata/i.test(vision.food_name) && /roti|prata|flatbread|paratha|parotta/i.test(i.name))))
    // ---- Step 3: per-component lookup for unconsumed components ----
    const items: Array<{
      name: string
      grams: number | null
      portionConfidence: number
      matchQuality: number
      matchedNutrients: number
      source: string | null
      kcalContribution: number | null
      sodiumContribution?: number | null
      weightUsedG: number | null
      per100g: IngredientNutrients | null
    }> = []
    const sources: string[] = []
    const apiErrors: string[] = []
    const unmatched: string[] = []
    const partialNotes: string[] = []
    const totals: Record<keyof IngredientNutrients, number> = {
      kcal: 0, carbs: 0, sugar: 0, freeSugar: 0, sodium: 0, protein: 0, fat: 0, satfat: 0, transfat: 0, dietChol: 0, fibre: 0,
    }
    const covered: (keyof IngredientNutrients)[] = []

    let forcedClarification = false
    const nutrientReliability: Partial<Record<keyof IngredientNutrients, { sources: number; qualitySum: number }>> = {}
    // Per-nutrient reliability: which source supplied each nutrient and how
    // trustworthy that source is for that nutrient (whole-dish references are
    // strongest for their own dish; USDA generic rows are weaker for
    // regional prepared dishes).
    function sourceQualityFor(kind: string, prepared: boolean): number {
      return kind === 'myfcd' ? (prepared ? 0.95 : 0.85) : prepared ? 0.7 : 0.55
    }
    function addContribution(
      label: string,
      grams: number | null,
      ref: LookupResult,
      matchQuality: number,
      portionConfidence: number,
    ) {
      if (grams !== null) {
        const adjusted = ref.per100g
        let matchedNutrients = 0
        const srcQ = sourceQualityFor(ref.kind, ref.prepared)
        for (const k of Object.keys(adjusted) as (keyof IngredientNutrients)[]) {
          const v = adjusted[k]
          if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
            totals[k] += (v * grams) / 100
            if (!covered.includes(k)) covered.push(k)
            matchedNutrients++
            const entry = nutrientReliability[k] ??= { sources: 0, qualitySum: 0 }
            entry.sources++
            entry.qualitySum += srcQ
          }
        }
        items.push({
          name: label,
          grams,
          portionConfidence,
          matchQuality,
          matchedNutrients,
          source: ref.source,
          kcalContribution:
            adjusted.kcal === null ? null : Math.round((adjusted.kcal * grams) / 100),
          sodiumContribution:
            adjusted.sodium === null ? null : Math.round((adjusted.sodium * grams) / 100),
          weightUsedG: grams,
          per100g: adjusted,
        })
        if (!sources.includes(ref.source)) sources.push(ref.source)
      } else {
        items.push({
          name: label,
          grams: null,
          portionConfidence,
          matchQuality,
          matchedNutrients: 0,
          source: ref.source,
          kcalContribution: null,
          sodiumContribution: null,
          weightUsedG: null,
          per100g: null,
        })
        partialNotes.push(`${label}: portion weight unknown — excluded from totals (not zero)`)
      }
    }

    for (let i = 0; i < vision.ingredients.length; i++) {
      const ing = vision.ingredients[i]
      let grams = gramsFor(ing)
      const explicitGrams = ing.estimated_grams == null && /\d{1,4}(\.\d+)?\s*g\b/.test(ing.portion_description)
      let pConf = body.skipVision ? portionConfidenceFrom(ing.confidence, explicitGrams) : Math.min(0.65, portionConfidenceFrom(ing.confidence, false))
      try {
        const local = i === stapleIndex && dishMatch ? dishMatch : regionalDishLookup(regionalRows,[ing.name])
        const lookupName = /roti canai|roti prata/i.test(vision.food_name) && /roti|flatbread|prata|paratha|parotta/i.test(ing.name) && !accompaniment.test(ing.name) ? vision.food_name : ing.name
        if (grams === null && local?.row.serving_weight_g && /roti|prata|paratha/i.test(ing.name)) {
          const desc = ing.portion_description.toLowerCase()
          const count = /\b(\d+|one|two|three)\s*(?:pieces?|pcs?|roti|prata)\b/.exec(desc)?.[1]
          if (count) {
            const n = ({one:1,two:2,three:3} as Record<string,number>)[count] ?? Number(count)
            if (n > 0 && n <= 10) {
              grams = n * Number(local.row.serving_weight_g)
              pConf = 0.4
              ing.estimated_grams = grams
              ing.portion_description += ' (reference serving weight; confirm)'
            }
          }
        }
        if (grams !== null) ing.estimated_grams = grams
        // User-picked manual reference wins for this ingredient — chosen from
        // USDA search results after an automatic mismatch, so no AI verify.
        const picked = body.pickedRefs?.[ing.name]
        if (picked?.per100g) {
          const manual: LookupResult = {
            per100g: { ...emptyNutrients(), ...picked.per100g },
            source: picked.description + ' (USDA ' + picked.dataType + ' - manually selected)',
            kind: 'usda',
            prepared: picked.dataType === 'Survey (FNDDS)',
          }
          console.log('[MANUAL] "' + ing.name + '" -> "' + picked.description + '"')
          addContribution(ing.name, grams, manual, 0.9, pConf)
          continue
        }
        let ref = local?.result ?? await usdaLookup(lookupName, true)

        // ---- Cooking-yield correction (universal, description-driven) ----
        // A matched USDA row described as raw/dry/uncooked holds 2-4x the
        // nutrients of its cooked equivalent. Vision reports COOKED weights,
        // so dilute per-100g values by the standard cooked-yield ratio for the
        // food type instead of silently inflating totals.
        let per100gAdj = ref.per100g
        const refDesc = (ref.source + ' ' + ing.name).toLowerCase()
        const isDryRef = /\b(raw|dry|uncooked|unprepared)\b/i.test(refDesc)
        const isCookedFood = /cooked|steamed|boiled|blanched|simmered/i.test(ing.name) || /fried|boiled|steamed/i.test(vision.cooking_method)
        if (isDryRef && isCookedFood) {
          let yieldFactor = 0.4
          if (/\b(noodle|pasta|spaghetti|macaroni)\b/i.test(refDesc)) yieldFactor = 0.42
          else if (/\b(rice|grain|barley|quinoa)\b/i.test(refDesc)) yieldFactor = 0.4
          else if (/\b(bean|legume|lentil|chickpea|pea)\b/i.test(refDesc)) yieldFactor = 0.45
          per100gAdj = { ...ref.per100g }
          for (const k of Object.keys(per100gAdj) as (keyof IngredientNutrients)[]) {
            if (per100gAdj[k] != null) per100gAdj[k] = Math.round((per100gAdj[k] as number) * yieldFactor * 100) / 100
          }
          partialNotes.push(`${ing.name}: dry/raw reference converted to cooked equivalent (yield ${(yieldFactor * 100).toFixed(0)}%) — confirm noodle type and portion if values look high`)
        }
        // Only supplement missing sugar from a verified equivalent prepared food.
        // Keep the primary reference intact; never use sugar from an unrelated dish.
        // Nutrient-specific fallback: when the primary reference lacks sugar,
        // saturated fat, trans fat, dietary cholesterol or free sugar, retry
        // with alternative verified references of the SAME food. A candidate
        // nutrient is accepted only when identity-adjacent macros (carbs,
        // fat) agree within tolerance — never from an unrelated dish.
        const MISSING_SUPPLEMENTABLE = ['sugar', 'satfat', 'transfat', 'dietChol'] as const
        const supplementable = local && ref && MISSING_SUPPLEMENTABLE.some(k => ref.per100g[k] == null)
        if (supplementable) {
          try {
            const secondary = await usdaLookup(lookupName, true)
            const supplemented: Record<string, number | null> = {}
            if (secondary && secondary.per100g) {
              const macroAgrees = ref.per100g.carbs == null || secondary.per100g.carbs == null ||
                Math.abs(secondary.per100g.carbs - ref.per100g.carbs) <= 12
              const fatAgrees = ref.per100g.fat == null || secondary.per100g.fat == null ||
                Math.abs(secondary.per100g.fat - ref.per100g.fat) <= 10
              if (macroAgrees && fatAgrees) {
                const verified = await verifySuitability(lookupName, secondary.source, 'USDA equivalent prepared food, nutrient supplement')
                if (verified.suitable) {
                  const added: string[] = []
                  for (const k of MISSING_SUPPLEMENTABLE) {
                    if (ref.per100g[k] == null && secondary.per100g[k] != null) {
                      supplemented[k] = secondary.per100g[k]
                      added.push(k)
                    }
                  }
                  if (added.length > 0) {
                    ref = {...ref, per100g:{...ref.per100g, ...supplemented}, source:ref.source + '; ' + added.join('/') + ' supplemented from ' + secondary.source}
                    partialNotes.push(`${ing.name}: ${added.join(', ')} supplemented from an equivalent reference (${secondary.source.split(' (')[0]})`)
                  }
                }
              }
            }
          } catch { /* Missing nutrients remain unknown if secondary lookup fails. */ }
        }
        if (!ref) {
          unmatched.push(ing.name)
          partialNotes.push(`${ing.name}: no suitable reference data`)
          items.push({
            name: ing.name,
            grams,
            portionConfidence: pConf,
            matchQuality: 0,
            matchedNutrients: 0,
            source: null,
            kcalContribution: null,
            weightUsedG: grams,
            per100g: null,
          })
          continue
        }
        // Derive sugar for this component only. A recipe must specify a
        // cooked yield and all nonzero ingredients must have sugar data.
        const recipeRow = local?.row
        if (ref.per100g.sugar == null && recipeRow?.recipe?.length && (recipeRow.serving_weight_g ?? 0) > 0) {
          let sugarPerRecipe = 0
          let complete = true
          let resolved = 0
          for (const ri of recipeRow.recipe) {
            if (!Number.isFinite(ri.raw_g) || ri.raw_g < 0) { complete = false; break }
            if (ri.raw_g === 0) continue
            try {
              const ingredientRef = await usdaLookup(ri.name.replace(/_/g, ' '), true)
              const sugar = ingredientRef?.per100g.sugar
              if (sugar == null || !Number.isFinite(sugar) || sugar < 0) { complete = false; break }
              sugarPerRecipe += sugar * ri.raw_g / 100
              resolved++
            } catch { complete = false; break }
          }
          const per100g = sugarPerRecipe * 100 / recipeRow.serving_weight_g!
          if (complete && resolved > 0 && (ref.per100g.carbs == null || per100g <= ref.per100g.carbs)) {
            ref = {...ref, per100g: {...ref.per100g, sugar: per100g}, source: ref.source + '; sugar estimated from stored recipe and USDA ingredients'}
            partialNotes.push(`${ing.name}: sugar estimated from stored recipe and cooked serving weight`)
          }
        }
        // match quality: regional 0.85, verified USDA 0.7
        const matchQuality = local?.row.estimation_method === 'recipe-estimate' ? 0.65 : ref.kind === 'myfcd' ? 0.95 : 0.8
        addContribution(ing.name, grams, { ...ref, per100g: per100gAdj }, matchQuality, pConf)
      } catch (lookupErr) {
        const msg = lookupErr instanceof Error ? lookupErr.message : String(lookupErr)
        if (msg.startsWith('USDA_LOOKUP_ERROR:')) {
          apiErrors.push(`${ing.name} (${msg.slice(0, 120)})`)
          console.error(`[LOOKUP-ERR] "${ing.name}": USDA API failure — NOT a food mismatch:`, msg.slice(0, 200))
        } else {
          unmatched.push(ing.name)
          partialNotes.push(`${ing.name}: no suitable reference data`)
        }
      }
    }

    console.log(
      `[SUMMARY] dish="${vision.food_name}" components=${vision.ingredients.length} dishMatch=${dishMatch ? 'yes' : 'no'} matched=${items.filter((x) => x.per100g).length} unmatched=${unmatched.length} apiErrors=${apiErrors.length}`,
    )

    // ---- Step 3b: nutrient-specific partial totals ----
    // Sugar and free sugar use per-nutrient partial summation: values are
    // summed from every ingredient that HAS them, with missing contributors
    // counted so the UI can label the estimate partial instead of all-or-nothing.
    // (kcal/carbs/protein etc. keep the stricter completeness rule because
    // macro-derived fallbacks cover them.)
    const sugarItems = items.filter(x => x.per100g && x.grams !== null && typeof x.per100g.sugar === 'number' && Number.isFinite(x.per100g.sugar))
    const sugarTotal = sugarItems.reduce((sum, x) => sum + ((x.per100g!.sugar ?? 0) * x.grams!) / 100, 0)
    const sugarMissing = Math.max(0, vision.ingredients.length - sugarItems.length)
    const freeSugarItems = items.filter(x => x.per100g && x.per100g.freeSugar != null)
    const freeSugarTotal = freeSugarItems.reduce((sum, x) => sum + ((x.per100g!.freeSugar ?? 0) * x.grams!) / 100, 0)
    const freeSugarMissing = items.filter(x => x.per100g && x.per100g.freeSugar == null).length
    const sugarPartialKnown = sugarItems.length > 0
    const freeSugarPartialKnown = freeSugarItems.length > 0
    const sugarPartial = sugarPartialKnown && sugarMissing > 0

    // WHO definition of free sugar: added sugars + sugars naturally present in
    // honey, syrups, fruit/vegetable JUICES and fruit-juice concentrates.
    // EXCLUDED: naturally occurring sugars in whole fruits, plain vegetables
    // and plain milk (lactose). Sweetened condensed milk contributes only its
    // ADDED sugar — its lactose is milk sugar, not free sugar.

    // Confirmed-zero foods: whole fruits, plain vegetables, plain unsweetened
    // milk. Their sugars are entirely naturally occurring.
    const NATURAL_ONLY = /\b(apple|banana|pisang|orange|epal|fruit|papaya|watermelon|melon|mango|durian|pear|grape|guava|pineapple|vegetable|cucumber|salad|plain milk|milk\b(?!.*condensed)(?!.*sweetened))/i

    // Added-sugar ingredient detector for recipe-based derivation.
    const ADDED_SUGAR = /\b(sugar|gula|syrup|honey|kaya|jam|cordial|sweetened condensed)\b/i
    // Fruit juice: WHO counts its sugars as free.
    const JUICE = /\b(juice|jus)\b/i
    // Sweetened milk drink: added sugar portion estimated at ~50% of its sugar
    // (the rest is lactose) — conservative, clearly labelled as an estimate.
    const SWEETENED_MILK = /(sweetened condensed milk|tek tarik|teh tarik|bubble tea|boba|milo|iced milo|coffee milk|kopi)/i

    let freeSugarFromRecipe = 0
    let freeSugarEvidence = false
    for (const x of items) {
      if (!x.per100g || x.per100g.sugar == null || !x.name) continue
      const name = x.name
      const contribution = ((x.per100g.sugar ?? 0) * x.grams!) / 100
      if (ADDED_SUGAR.test(name)) {
        // Table sugar/honey/syrup/jam/kaya: 100% free sugar.
        freeSugarFromRecipe += contribution
        freeSugarEvidence = true
      } else if (JUICE.test(name)) {
        // Fruit juice sugars are free sugars per WHO.
        freeSugarFromRecipe += contribution
        freeSugarEvidence = true
      } else if (SWEETENED_MILK.test(name)) {
        // ~50% of the sugar in sweetened milk drinks is added; the rest is
        // lactose. Conservative documented estimate — never presented as exact.
        freeSugarFromRecipe += contribution * 0.5
        freeSugarEvidence = true
      } else if (NATURAL_ONLY.test(name)) {
        // Confirmed natural-only source: 0 g free sugar (distinguished from
        // unavailable). Lactose in plain milk excluded per WHO.
        freeSugarEvidence = true
      }
    }

    const freeSugarFinal = (() => {
      // Reference freeSugar values take priority when present.
      if (freeSugarPartialKnown) {
        // Cap ONLY against a complete, reliable total sugar. A partial total
        // (some ingredients missing sugar data) must not truncate free sugar —
        // the partial sum is "at least", not the true total.
        if (sugarPartialKnown && !sugarPartial) return Math.min(freeSugarTotal, sugarTotal)
        return freeSugarTotal
      }
      // Recipe-derived: only when positive evidence exists.
      if (freeSugarEvidence) return freeSugarFromRecipe
      return null
    })()

    // Sugar display semantics: a partial sum is reported with its "at least"
    // character rather than being presented as the complete total.
    const sugarAtLeast = sugarPartial

    const sugarFinal = sugarPartialKnown ? Math.round(sugarTotal * 10) / 10 : null

    // ---- Step 3d: broth double-count prevention (recomputes totals) ----
    // When the staple component is itself a soup/noodle dish (its reference
    // includes the cooking liquid), an explicitly listed broth ingredient
    // largely re-counts the same liquid. Strip the broth's sodium/macro
    // contribution to a flavour note, keeping only what exceeds the staple's
    // per-serving liquid contribution. Never applied to non-soup meals.
    const isSoupMeal = /\b(soup|broth|noodle|laksa|mee|ramen|pho|udon)\b/i.test(vision.food_name) || items.some(x => /\bbroth\b/i.test(x.name))
    const brothItems = items.filter(x => /\b(broth|stock|soup base)\b/i.test(x.name))
    if (isSoupMeal && brothItems.length > 0) {
      for (const broth of brothItems) {
        if (broth.per100g) {
          // Broth kept for identity; its nutrients already ride on the soup
          // staple reference — reduce to the garnish-level remainder.
          broth.per100g = {
            ...broth.per100g,
            sodium: broth.per100g.sodium != null ? Math.round(broth.per100g.sodium * 0.25 * 10) / 10 : null,
            kcal: broth.per100g.kcal != null ? Math.round(broth.per100g.kcal * 0.25 * 10) / 10 : null,
            fat: broth.per100g.fat != null ? Math.round(broth.per100g.fat * 0.25 * 10) / 10 : null,
          }
          partialNotes.push(`${broth.name}: broth sodium/energy largely already included in the soup base — reduced to the residual portion to avoid double-counting`)
        }
      }
    }

    // ---- Step 3e: meal-level plausibility engine ----
    // Universal checks driven by the meal's own total weight and food
    // category — no arbitrary universal kcal/sodium caps. Suspicious results
    // are flagged with their detected root cause; the values themselves are
    // never silently altered.
    const totalWeight = items.reduce((sum, x) => sum + (x.grams ?? 0), 0)
    const plausibility: string[] = []
    if (totalWeight > 0) {
      const kcalPer100g = totals.kcal / totalWeight * 100
      const sodiumPer100g = totals.sodium / totalWeight * 100
      // Energy density: prepared mixed meals run ~60-250 kcal/100g; even the
      // densest fried/oily dishes stay under ~600. Above 650/100g the
      // calculation (not the food) is suspect — usually dry refs or oil
      // double-counting.
      if (kcalPer100g > 650) {
        plausibility.push(`Energy density ${Math.round(kcalPer100g)} kcal/100g exceeds any prepared food — likely dry/raw reference matched to cooked weight or double-counted oil`)
      }
      // Sodium: ready-to-eat dishes rarely exceed ~1200 mg/100g (soy-heavy
      // dips top out ~800).
      if (sodiumPer100g > 1200) {
        plausibility.push(`Sodium density ${Math.round(sodiumPer100g)} mg/100g exceeds any prepared dish — check for concentrated stock/seasoning references`)
      }
      // Carbs can't exceed total weight and sugar can't exceed carbs
      if (totals.carbs > totalWeight * 1.1) {
        plausibility.push('Total carbohydrates exceed the total meal weight — weights or references are inconsistent')
      }
    } else if (items.length > 0) {
      plausibility.push('No ingredient weights could be estimated — portion confirmation required')
    }
    if (plausibility.length > 0) {
      partialNotes.push(...plausibility.slice(0, 3))
      // Root-cause auto-correction: dry/raw refs already yield-adjusted above;
      // anything still implausible keeps its uncertainty and requests user
      // confirmation rather than being silently altered.
      forcedClarification = plausibility.length > 0
    }

    // Recompute totals from the (possibly adjusted) items so plausibility
    // checks and displayed values reflect broth/yield corrections.
    const recomputedTotals: Record<string, number> = {}
    const recomputedCovered = new Set<string>()
    for (const k of Object.keys(totals) as (keyof IngredientNutrients)[]) {
      recomputedTotals[k] = 0
      for (const x of items) {
        if (x.per100g && x.grams !== null && x.per100g[k] != null) {
          recomputedTotals[k] += (x.per100g[k] as number) * x.grams / 100
          recomputedCovered.add(k)
        }
      }
    }
    for (const k of Object.keys(recomputedTotals)) {
      totals[k as keyof IngredientNutrients] = recomputedTotals[k]
      if (recomputedCovered.has(k as keyof IngredientNutrients) && !covered.includes(k as keyof IngredientNutrients)) covered.push(k as keyof IngredientNutrients)
    }

    // ---- Step 4: deterministic validation engine ----
    // Checks plausibility of the computed result; inconsistencies are recorded
    // as notes and lower the displayed confidence — never silently altered.
    const validationIssues: string[] = []
    const plausible = (v: number | null | undefined) => v == null || (Number.isFinite(v) && v >= 0)
    for (const x of items) {
      const per = x.per100g
      if (!per) continue
      if (per.sugar != null && per.carbs != null && per.sugar > per.carbs + 0.5)
        validationIssues.push(`${x.name}: sugar exceeds total carbohydrates — reference may be unreliable`)
      if (per.satfat != null && per.fat != null && per.satfat > per.fat + 0.5)
        validationIssues.push(`${x.name}: saturated fat exceeds total fat — reference may be unreliable`)
      if (per.freeSugar != null && per.sugar != null && per.freeSugar > per.sugar + 0.5)
        validationIssues.push(`${x.name}: free sugar exceeds total sugar — reference may be unreliable`)
      for (const [k, v] of Object.entries(per)) {
        if (v != null && (!Number.isFinite(v) || v < 0))
          validationIssues.push(`${x.name}: implausible ${k} value`)
      }
      if (per.kcal != null && per.carbs != null && per.protein != null && per.fat != null) {
        const derived = per.carbs * 4 + per.protein * 4 + per.fat * 9
        if (derived > 0 && (per.kcal < derived * 0.5 || per.kcal > derived * 1.7))
          validationIssues.push(`${x.name}: kcal inconsistent with macronutrients — flagged as uncertain`)
      }
    }
    if (!plausible(totals.kcal) || !plausible(totals.carbs) || !plausible(totals.sodium))
      validationIssues.push('Computed totals contain implausible values')

    // ---- Step 4b: assemble result ----
    const completeNutrient = (key: keyof IngredientNutrients) => covered.includes(key) && items.filter(x=>x.per100g && x.grams !== null).every(x=>typeof x.per100g![key] === 'number' && Number.isFinite(x.per100g![key]))
    // kcal: when a matched reference lacks kcal but provides macros, derive
    // it (4/4/9 per g) so one kcal-null reference doesn't null the whole
    // estimate. Macros remain null when genuinely missing.
    const kcalCoveredItems = items.filter(x=>x.per100g && x.grams !== null)
    const kcalEstimable = kcalCoveredItems.length > 0 && kcalCoveredItems.every(x=>
      x.per100g!.kcal !== null || (x.per100g!.carbs !== null && x.per100g!.protein !== null && x.per100g!.fat !== null))
    const kcalValue = kcalEstimable
      ? kcalCoveredItems.reduce((sum, x) => {
          const g = (x.grams ?? 0) / 100
          if (x.per100g!.kcal !== null) return sum + x.per100g!.kcal * g
          return sum + ((x.per100g!.carbs ?? 0) * 4 + (x.per100g!.protein ?? 0) * 4 + (x.per100g!.fat ?? 0) * 9) * g
        }, 0)
      : null
    const nutrition = {
      kcal: kcalValue !== null ? Math.round(kcalValue) : null,
      carbs: completeNutrient('carbs') ? Math.round(totals.carbs * 10) / 10 : null,
      // Sugar: partial-sum of available references (missing contributors make
      // it a partial estimate, not unavailable). Free sugar derived per above,
      // capped at total sugar, labelled with its estimation method.
      sugar: sugarFinal,
      sugarAtLeast: sugarAtLeast,
      freeSugar: freeSugarFinal !== null ? Math.round(freeSugarFinal * 10) / 10 : null,
      sodium: completeNutrient('sodium') ? Math.round(totals.sodium) : null,
      protein: completeNutrient('protein') ? Math.round(totals.protein * 10) / 10 : null,
      fat: completeNutrient('fat') ? Math.round(totals.fat * 10) / 10 : null,
      satfat: completeNutrient('satfat') ? Math.round(totals.satfat * 10) / 10 : null,
      transfat: completeNutrient('transfat') ? Math.round(totals.transfat * 10) / 10 : null,
      dietChol: completeNutrient('dietChol') ? Math.round(totals.dietChol) : null,
      fibre: completeNutrient('fibre') ? Math.round(totals.fibre * 10) / 10 : null,
    }

    if (validationIssues.length) {
      partialNotes.push(...validationIssues.slice(0, 4))
      apiErrors.push(`${validationIssues.length} validation issue(s) detected`)
    }
    if (sugarPartial) partialNotes.push(`Total sugar is a partial estimate ("at least ${Math.round(sugarTotal * 10) / 10} g"): ${sugarMissing} ingredient(s) had no sugar reference; summed from the remaining matched references`)
    if (freeSugarFinal === 0 && freeSugarEvidence) partialNotes.push('Free sugar 0 g: all sugars in this meal are naturally occurring (whole fruit, vegetables or plain milk) — not free sugars per the WHO definition')
    else if (freeSugarFinal != null && freeSugarFromRecipe > 0 && !freeSugarPartialKnown) partialNotes.push('Free sugar estimated from recognised sweetened ingredients (added sugar, honey, syrup, sweetened milk — lactose excluded) or fruit juice per the WHO definition')
    else if (freeSugarFinal === null) partialNotes.push('Free sugar unavailable: no free-sugar reference and no identifiable sweetened ingredients — natural sugar is not counted as free sugar')

    const confidence = computeConfidence(
      items.map((it) => ({
        matchQuality: it.matchQuality,
        grams: it.grams,
        portionConfidence: it.portionConfidence,
        matchedNutrients: it.matchedNutrients,
      })),
      apiErrors.length,
      unmatched.length,
      Math.max(1, vision.ingredients.length),
    )
    console.log(`[CONF] ${confidence.level} (${confidence.score}) — ${confidence.factors}`)

    // Coverage: share of detected components actually contributing data.
    // Low coverage (e.g. 1/4 components matched) makes the total unreliable
    // — flag as partial and force uncertainty to high.
    const matchedCount = items.filter((x) => x.per100g && x.grams !== null && x.matchedNutrients > 0).length
    const coverage = matchedCount / Math.max(1, vision.ingredients.length)
    const isPartial = coverage < 1 || unmatched.length > 0 || partialNotes.length > 0
    const prepUnknown = vision.cooking_method === 'unknown'
    if (!body.skipVision && confidence.level === 'high') { confidence.level = 'medium'; confidence.score = Math.min(confidence.score, 0.74) }
    const uncertainty = vision.recognition_uncertainty === 'high' || isPartial || apiErrors.length > 0 || confidence.level === 'low' || prepUnknown ? 'high' : 'medium'

    // Follow-up questions the user should confirm (pieces, sauce amounts),
    // with structured metadata for the UI (affected ingredient, reason,
    // options). Questions arrive BEFORE results are finalised.
    const confirmQuestions = [...(vision.questions ?? [])]
    const questionDetails = (Array.isArray(vision.question_details) ? vision.question_details : [])
      .filter((q) => q && typeof q.question === 'string' && q.question.trim())
      .slice(0, 4)
      .map((q) => ({
        ...q,
        // The model may omit options or return non-strings — normalise so the
        // client never renders undefined.
        options: Array.isArray(q.options) && q.options.length > 0
          ? q.options.map((o: unknown) => (typeof o === 'string' ? o : String(o))).slice(0, 6)
          : ['Yes', 'No', 'Not sure'],
        reason: typeof q.reason === 'string' && q.reason.trim() ? q.reason : 'Affects the estimated values',
        ingredient: typeof q.ingredient === 'string' && q.ingredient.trim() ? q.ingredient : null,
        affects: typeof q.affects === 'string' && q.affects.trim() ? q.affects : 'reference',
      }))

    if (forcedClarification && questionDetails.length < 4) {
      questionDetails.push({
        question: 'These values look unusually high — how much of this meal did you actually eat, and was oil or concentrated seasoning added?',
        ingredient: null,
        reason: 'Implausible energy or sodium density detected in the calculation',
        options: ['All pictured food, normal oil', 'About half of each component', 'Not sure'],
        affects: 'portion',
      })
    }
    if (!body.skipVision && !body.answers && foodCategory !== 'packaged_snack') {
      const q = { question: 'How much of the photographed meal did you actually eat?', ingredient: null, reason: 'A photo cannot establish consumed weight. Include the number of pieces and sauce amount in your answer.', options: ['All pictured food', 'About half of each component', 'Not sure'], affects: 'portion' }
      if (questionDetails.length === 0) {
        for (const question of confirmQuestions.slice(0, 3)) questionDetails.push({question, ingredient:null, reason:'Confirm the preparation or amount', options:['Not sure'], affects:'portion'})
      }
      if (questionDetails.length >= 4) questionDetails.pop()
      questionDetails.push(q)
      confirmQuestions.splice(0, confirmQuestions.length, ...questionDetails.map(x=>x.question))
    }

    // Preparation/portion certainty: explicit data-quality signals beyond
    // match coverage. Vision-reported low portion confidence or an unknown
    // cooking method both degrade certainty.
    const preparationCertainty = vision.cooking_method === 'unknown' ? 'unknown' : 'known'
    const portionCertainty = items.every((it) => it.grams !== null) ? 'estimated' : 'unknown'
    const portionCertaintyAvg = items.length
      ? items.reduce((acc, it) => acc + (it.grams === null ? 0.2 : it.portionConfidence), 0) / items.length
      : 0

    return json({
      foodName: vision.food_name,
      foodCategory,
      provenance: 'database',
      alternativeNames: Array.isArray(vision.alternative_names) ? vision.alternative_names.slice(0, 5) : [],
      recognitionUncertainty: vision.recognition_uncertainty ?? 'medium',
      servingLabel: vision.serving_label,
      cookingMethod: vision.cooking_method,
      ingredients: vision.ingredients,
      nutritionPerServing: nutrition,
      questions: confirmQuestions,
      questionDetails,
      preparationCertainty,
      portionCertainty,
      /** Per-nutrient uncertainty: low only when every contributing ingredient
       *  supplied the nutrient via a high-quality source AND portions were
       *  confidently estimated. Photo recognition alone never implies low. */
      nutrientUncertainty: (() => {
        const keys = ['kcal', 'carbs', 'sugar', 'freeSugar', 'protein', 'fat', 'satfat', 'fibre', 'sodium'] as const
        return keys.map((k) => {
          const rel = nutrientReliability[k]
          const present = covered.includes(k)
          if (!present) {
            // freeSugar is genuinely absent for natural-only meals — 'unknown'
            // is a data state, not low confidence in other nutrients.
            return { nutrient: k, value: null, uncertainty: 'unknown' as const, reason: 'No reference data supplied this nutrient' }
          }
          const avgQuality = rel ? rel.qualitySum / rel.sources : 0
          const partial = k === 'sugar' && sugarPartial
          const estimated = k === 'freeSugar' && freeSugarFromRecipe > 0
          let level: 'low' | 'moderate' | 'high' | 'unknown'
          if (partial || estimated || prepUnknown) level = 'high'
          else if (avgQuality >= 0.85 && portionCertaintyAvg >= 0.7) level = 'low'
          else if (avgQuality >= 0.55) level = 'moderate'
          else level = 'high'
          const reasonBits = []
          if (partial) reasonBits.push('some ingredients had no sugar reference — partial sum')
          if (estimated) reasonBits.push('derived from recognised sweetened ingredients')
          if (avgQuality < 0.85) reasonBits.push('reference match quality moderate')
          if (portionCertaintyAvg < 0.7) reasonBits.push('portion weights estimated from photo')
          return { nutrient: k, value: Math.round((totals[k] ?? 0) * 10) / 10, uncertainty: level, reason: reasonBits.join('; ') || 'Well-supported by matched references' }
        })
      })(),
      uncertaintyReasons: [
        ...partialNotes.slice(0, 3),
        ...(vision.cooking_method === 'unknown' ? ['Cooking method not identified'] : []),
        ...(items.some((it) => it.grams === null) ? ['Some portion weights could not be estimated'] : []),
        ...(!body.skipVision ? ['Photo-based weights and recipe composition are estimates'] : []),
        ...(nutrition.sugar === null ? ['Total sugar is missing from at least one reference'] : []),
        ...(vision.recognition_uncertainty === 'high' ? ['Food recognition was uncertain'] : []),
      ],
      /** True when only some components matched — UI must show "Partial Estimate". */
      partial: isPartial,
      /** Fraction of components contributing data (0..1). */
      coverage: Math.round(coverage * 100) / 100,
      /** Per-item matched-reference breakdown for display. */
      itemBreakdown: items.map((it) => ({
        name: it.name,
        weightUsedG: it.weightUsedG,
        source: it.source,
        kcalContribution: it.kcalContribution,
        per100g: it.per100g,
        /** 'matched' | 'unmatched' | 'error' — per-component indicator. */
        status: it.per100g
          ? 'matched'
          : apiErrors.some((e) => e.startsWith(it.name))
            ? 'error'
            : 'unmatched',
      })),
      sources,
      matchedIngredients: matchedCount,
      totalIngredients: vision.ingredients.length,
      unmatchedIngredients: unmatched,
      apiErrors,
      partialNotes,
      confidence,
      uncertainty,
      disclaimer:
        'Estimates from approved regional and USDA reference databases are approximations, not measurements. Missing values mean no suitable reference data was found — they are not zero. Never use in place of medical or dietetic advice.',
      model: ILMU_VISION_MODEL,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg === 'VISION_NO_KEY')
      return json({ error: 'Vision service is not configured. Please contact support.' }, 503)
    if (msg === 'VISION_RATE')
      return json({ error: 'Vision service is busy. Please try again in a moment.' }, 429)
    if (msg.startsWith('VISION_'))
      return json(
        { error: 'Could not analyse the photo. Try a clearer shot or enter the meal manually.' },
        502,
      )
    console.error('analyse-food failure:', err instanceof Error ? err.message.replace(/api_key=[^&\s]+/g,'api_key=[redacted]') : 'unknown error')
    return json({ error: 'Food analysis failed. Please try again later.' }, 502)
  }
})

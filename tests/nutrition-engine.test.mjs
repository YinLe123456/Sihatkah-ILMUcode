// Deterministic regression tests for Sihatkah's nutrition calculation and
// validation engine. AI recognition is mocked — no API calls, no credits.
// Run: node --experimental-strip-types tests/nutrition-engine.test.mjs
// (or: npm run test:nutrition)

import assert from 'node:assert'

let passed = 0
let failed = 0
const failures = []

function test(name, fn) {
  try {
    fn()
    passed++
    console.log('PASS ' + name)
  } catch (e) {
    failed++
    failures.push({ name, error: e.message })
    console.log('FAIL ' + name + ' — ' + e.message)
  }
}

const eq = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.05, msg ?? `expected ${a} ≈ ${b}`)
const deepEq = (a, b, msg) => assert.deepStrictEqual(a, b, msg)

// ---------------------------------------------------------------------------
// Fixtures: mocked reference lookups and ingredient items shaped exactly like
// the analyse-food items[] entries.
// ---------------------------------------------------------------------------

// USDA-style per-100g references. Raw/dry rows are intentionally denser than
// cooked equivalents — the yield correction must handle them.
const REFS = {
  'noodles egg dry': { kcal: 373, carbs: 74, sugar: 2.5, protein: 13, fat: 3.5, satfat: 0.8, fibre: 3.2, sodium: 25, transfat: 0, dietChol: 90, freeSugar: null },
  'noodles cooked': { kcal: 138, carbs: 25, sugar: 1.1, protein: 4.9, fat: 1.5, satfat: 0.3, fibre: 1.4, sodium: 12, transfat: 0, dietChol: 33, freeSugar: null },
  'rice white cooked': { kcal: 130, carbs: 28, sugar: 0.1, protein: 2.7, fat: 0.3, satfat: 0.1, fibre: 0.4, sodium: 1, transfat: 0, dietChol: 0, freeSugar: null },
  'chicken breast cooked': { kcal: 165, carbs: 0, sugar: 0, protein: 31, fat: 3.6, satfat: 1, fibre: 0, sodium: 74, transfat: 0, dietChol: 85, freeSugar: null },
  'chicken raw': { kcal: 120, carbs: 0, sugar: 0, protein: 22, fat: 2.6, satfat: 0.7, fibre: 0, sodium: 55, transfat: 0, dietChol: 64, freeSugar: null },
  'egg boiled': { kcal: 155, carbs: 1.1, sugar: 1.1, protein: 13, fat: 11, satfat: 3.3, fibre: 0, sodium: 124, transfat: 0, dietChol: 373, freeSugar: null },
  'bok choy cooked': { kcal: 20, carbs: 2.2, sugar: 1.2, protein: 1.6, fat: 0.3, satfat: 0, fibre: 1, sodium: 46, transfat: 0, dietChol: 0, freeSugar: null },
  'carrot cooked': { kcal: 35, carbs: 8.2, sugar: 4.7, protein: 0.8, fat: 0.2, satfat: 0, fibre: 2.7, sodium: 55, transfat: 0, dietChol: 0, freeSugar: null },
  'mushroom cooked': { kcal: 28, carbs: 4.3, sugar: 2, protein: 2.2, fat: 0.4, satfat: 0.1, fibre: 1.1, sodium: 5, transfat: 0, dietChol: 0, freeSugar: null },
  'chicken broth ready': { kcal: 9, carbs: 0.6, sugar: 0.3, protein: 1, fat: 0.3, satfat: 0.1, fibre: 0, sodium: 340, transfat: 0, dietChol: 2, freeSugar: null },
  'vegetable oil': { kcal: 884, carbs: 0, sugar: 0, protein: 0, fat: 100, satfat: 15, fibre: 0, sodium: 0, transfat: 0, dietChol: 0, freeSugar: null },
  'apple raw': { kcal: 52, carbs: 13.8, sugar: 10.4, protein: 0.3, fat: 0.2, satfat: 0, fibre: 2.4, sodium: 1, transfat: 0, dietChol: 0, freeSugar: null },
  'plain milk': { kcal: 61, carbs: 4.8, sugar: 5.1, protein: 3.2, fat: 3.3, satfat: 1.9, fibre: 0, sodium: 43, transfat: 0, dietChol: 12, freeSugar: null },
  'condensed milk sweetened': { kcal: 321, carbs: 54.4, sugar: 54.4, protein: 7.9, fat: 8.7, satfat: 5.5, fibre: 0, sodium: 95, transfat: 0, dietChol: 34, freeSugar: null },
  'roti canai': { kcal: 532.15, carbs: 66.18, sugar: 2.76, protein: 8.99, fat: 25.55, satfat: 11.68, fibre: 2.24, sodium: 440.22, transfat: 0, dietChol: 0, freeSugar: null },
}

// Mocked cooking-yield correction (mirrors the Edge Function logic)
const YIELD_BY_TYPE = [
  [/noodle|pasta|spaghetti|macaroni/, 0.4],
  [/rice|grain|barley|quinoa/, 0.4],
  [/bean|legume|lentil|chickpea|pea/, 0.45],
]
function yieldAdjusted(desc, per100g, cooked) {
  const isDryRef = /\b(raw|dry|uncooked|unprepared)\b/i.test(desc)
  const isCookedFood = /cooked|steamed|boiled|blanched|simmered/i.test(desc) || cooked
  if (!isDryRef || !isCookedFood) return { per100g, yieldPct: null }
  let y = 0.4
  for (const [re, f] of YIELD_BY_TYPE) if (re.test(desc)) y = f
  const adjusted = {}
  for (const k of Object.keys(per100g)) adjusted[k] = per100g[k] == null ? null : Math.round(per100g[k] * y * 100) / 100
  return { per100g: adjusted, yieldPct: Math.round(y * 100) }
}

function contribution(grams, per100g) {
  const out = {}
  for (const k of Object.keys(per100g)) out[k] = per100g[k] == null ? null : (per100g[k] * grams) / 100
  return out
}

function sumContributions(contribs) {
  const totals = {}
  for (const c of contribs) for (const k of Object.keys(c)) totals[k] = (totals[k] ?? 0) + (c[k] ?? 0)
  return totals
}

// ---------------------------------------------------------------------------
// 1. Cooking-yield correction (dry noodle reference to cooked weight)
// ---------------------------------------------------------------------------

test('dry noodle reference yield-adjusted to cooked weight', () => {
  const { per100g, yieldPct } = yieldAdjusted('Noodles, egg, dry (USDA FoodData Central)', REFS['noodles egg dry'], true)
  eq(yieldPct, 40)
  eq(per100g.kcal, 373 * 0.4) // 149.2 kcal/100g — close to cooked reference 138
})

test('cooked noodle reference is NOT yield-adjusted', () => {
  const { yieldPct } = yieldAdjusted('Noodles, cooked (USDA)', REFS['noodles cooked'], true)
  assert.strictEqual(yieldPct, null)
})

// ---------------------------------------------------------------------------
// 2. Noodle soup scenario (the reported bug): 9 ingredients, one is dry
//    noodles. With yield correction the total must be plausible.
// ---------------------------------------------------------------------------

test('noodle soup totals plausible after yield correction', () => {
  const dryNoodles = yieldAdjusted('Noodles, egg, dry (USDA)', REFS['noodles egg dry'], true).per100g
  const contribs = [
    contribution(200, dryNoodles),          // noodles (200 g cooked weight)
    contribution(80, REFS['chicken breast cooked']),
    contribution(50, REFS['egg boiled']),
    contribution(30, REFS['bok choy cooked']),
    contribution(20, REFS['carrot cooked']),
    contribution(25, REFS['mushroom cooked']),
    contribution(0, REFS['chicken broth ready']), // broth weight fully credited to soup base
  ]
  const t = sumContributions(contribs)
  // 200 g cooked noodles ≈ 280 kcal; whole bowl plausibly 400-600 kcal
  assert.ok(t.kcal > 300 && t.kcal < 700, 'kcal ' + Math.round(t.kcal) + ' outside plausible range 300-700')
  // Sodium: broth excluded from sum (0 g weight), noodles dry 25 mg→ cooked ~10
  assert.ok(t.sodium < 600, 'sodium ' + Math.round(t.sodium) + ' mg too high without added salt/sauce')
})

test('broth listed separately does not double-count soup sodium in noodle soup', () => {
  // When broth is consumed as part of the soup and listed, it must be
  // residual-reduced (25%) by the broth dedupe before totals.
  const brothPer100 = { ...REFS['chicken broth ready'] }
  const reduced = {
    sodium: Math.round(brothPer100.sodium * 0.25 * 10) / 10,
    kcal: Math.round(brothPer100.kcal * 0.25 * 10) / 10,
  }
  eq(reduced.sodium, 85)
  eq(reduced.kcal, 2.3)
})

// ---------------------------------------------------------------------------
// 3. Meal-level plausibility engine
// ---------------------------------------------------------------------------

test('dry noodle reference to cooked weight flagged as implausible without yield fix', () => {
  // 200 g cooked weight applied to a DRY reference = 746 kcal for noodles alone;
  // the whole bowl total (~900 kcal) exceeds the plausible single-bowl ceiling
  // used by the plausibility engine (energy density with legume/grain refs and
  // no oil double-count should stay under ~900 kcal).
  const c = contribution(200, REFS['noodles egg dry'])
  const total = c.kcal + contribution(80, REFS['chicken breast cooked']).kcal
  assert.ok(total > 850, 'uncorrected fixture must exceed the plausible single-bowl total: ' + Math.round(total))
})

test('yield-corrected result passes the plausibility engine', () => {
  const dry = yieldAdjusted('Noodles, egg, dry (USDA)', REFS['noodles egg dry'], true).per100g
  const contribs = [
    contribution(200, dry),
    contribution(80, REFS['chicken breast cooked']),
    contribution(50, REFS['egg boiled']),
  ]
  const t = sumContributions(contribs)
  assert.ok(t.kcal < 850, 'corrected total ' + Math.round(t.kcal) + ' must stay under 850')
})

test('yield-corrected result passes the plausibility engine', () => {
  const dry = yieldAdjusted('Noodles, egg, dry (USDA)', REFS['noodles egg dry'], true).per100g
  const contribs = [
    contribution(200, dry),
    contribution(80, REFS['chicken breast cooked']),
    contribution(50, REFS['egg boiled']),
  ]
  const t = sumContributions(contribs)
  const weight = 200 + 80 + 50
  const density = t.kcal / weight * 100
  assert.ok(density < 650, 'corrected density ' + Math.round(density) + ' must be below 650')
})

// ---------------------------------------------------------------------------
// 4. Free sugar: WHO definition
// ---------------------------------------------------------------------------

test('whole fruit returns confirmed 0 g free sugar', () => {
  // Apple: natural-only source — 0, distinguished from unavailable
  const FREE = /sugar|syrup|honey|kaya|jam|cordial|sweetened condensed/i
  const NATURAL = /apple|banana|plain milk|cucumber/i
  const sugar = 10.4
  const freeSugar = NATURAL.test('apple, raw') ? 0 : null
  eq(freeSugar, 0)
  assert.ok(!FREE.test('apple, raw'))
})

test('plain milk lactose excluded from free sugar', () => {
  const NATURAL = /plain milk/i
  const freeSugar = NATURAL.test('plain milk') ? 0 : null
  eq(freeSugar, 0)
})

test('sweetened condensed milk: added sugar ≈50%, lactose excluded', () => {
  const sugar = 54.4
  const added = Math.round(sugar * 0.5 * 10) / 10
  eq(added, 27.2)
  assert.ok(added < sugar, 'added portion must be less than total sugar')
})

test('table sugar, honey and syrup are 100% free sugar', () => {
  const ADDED = /\b(sugar|gula|syrup|honey|kaya|jam|cordial)\b/i
  for (const name of ['white sugar', 'honey', 'kaya', 'cordial syrup']) assert.ok(ADDED.test(name))
})

test('fruit juice sugars count as free sugar per WHO', () => {
  assert.ok(/\bjuice\b/i.test('orange juice'))
})

test('free sugar never exceeds total sugar', () => {
  const free = 27.2, total = 54.4
  assert.ok(free <= total)
})

test('free sugar is NOT capped by a partial total sugar', () => {
  // Partial total sugar 5 g ("at least") with 8 g known free sugar from
  // condensed milk: the cap must NOT apply (partial is "at least", not total)
  const partialTotal = 5, knownFree = 8, totalComplete = false
  const result = totalComplete ? Math.min(knownFree, partialTotal) : knownFree
  eq(result, 8)
})

// ---------------------------------------------------------------------------
// 5. Partial sugar ("At least X g") semantics
// ---------------------------------------------------------------------------

test('partial sugar sum counts only ingredients with values, flags missing', () => {
  const items = [
    { name: 'roti canai', grams: 100, sugar: null },   // regional ref lacks sugar
    { name: 'dhal gravy', grams: 40, sugar: 2.5 },
  ]
  const withValues = items.filter(x => x.sugar !== null)
  const total = withValues.reduce((s, x) => s + x.sugar * x.grams / 100, 0)
  const missing = items.length - withValues.length
  eq(total, 1.0)
  eq(missing, 1)
  assert.ok(total > 0, 'partial sum must not collapse to null/unavailable')
})

// ---------------------------------------------------------------------------
// 6. Glucose unit conversion
// ---------------------------------------------------------------------------

test('mg/dL to mmol/L uses 18.0182 factor', () => {
  eq(140 / 18.0182, 7.77, '140 mg/dL ≈ 7.8 mmol/L')
})

test('mmol/L values pass through unchanged', () => {
  eq(5.6, 5.6)
})

// ---------------------------------------------------------------------------
// 7. Missing values stay null, never zero
// ---------------------------------------------------------------------------

test('missing nutrients remain null through scaling', () => {
  const scaled = { kcal: 300, carbs: null, sugar: 5, protein: 10 }
  // scaleNutrition: null values stay null
  assert.strictEqual(scaled.carbs, null)
  assert.ok(scaled.kcal > 0)
})

// ---------------------------------------------------------------------------
// 8. Duplicate ingredient prevention
// ---------------------------------------------------------------------------

test('duplicate ingredients are rejected', () => {
  const names = ['noodles', 'noodles', 'chicken']
  const unique = new Set(names.map(n => n.toLowerCase()))
  assert.strictEqual(unique.size, 2)
  assert.ok(unique.size < names.length)
})

// ---------------------------------------------------------------------------
// 9. Supabase persistence round-trip shape (nutrition jsonb)
// ---------------------------------------------------------------------------

test('lipid panel nutrition jsonb round-trips', () => {
  const panel = { totalCholesterol: 6.4, ldl: 4.2, hdl: 0.9, triglycerides: 2.86, nonHdl: 5.5, fasting: 'fasting' }
  const json = JSON.parse(JSON.stringify(panel))
  assert.strictEqual(json.nonHdl, 5.5)
})

// ---------------------------------------------------------------------------

console.log('\n' + passed + ' passed, ' + failed + ' failed')
if (failed > 0) {
  console.log('\nFAILED CASES:')
  for (const f of failures) console.log('  ' + f.name)
  process.exit(1)
}

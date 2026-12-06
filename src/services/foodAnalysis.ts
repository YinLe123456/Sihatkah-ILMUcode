import { supabase, isDemoMode as isDemo } from '../lib/supabase'

export interface Nutrition {
  kcal: number | null
  carbs: number | null
  sugar: number | null
  protein: number | null
  fat: number | null
  fibre: number | null
  sodium: number | null // mg
  satfat: number | null // g — from reference data
  /** Dietary trans fat (g) — present only when the reference provides it. */
  transfat?: number | null
  /** Dietary cholesterol (mg) — FOOD content, never a blood measurement. */
  dietChol?: number | null
  freeSugar?: number | null // g — distinct from total sugar; null when unknown
}

export interface FoodIngredient {
  name: string
  portion_description: string
  estimated_grams: number | null
  confidence: 'high' | 'medium' | 'low'
}

export type FoodCategory = 'meal' | 'beverage' | 'packaged_snack' | 'fruit' | 'unknown'
export type Provenance = 'manufacturer' | 'database' | 'user' | 'estimated'

export interface FoodAnalysis {
  foodName: string
  foodCategory?: FoodCategory
  brand?: string | null
  /** Declared package quantity/size text from the product label. */
  packageQuantity?: string | null
  packageGrams?: number | null
  /** How the reference nutrition is expressed. */
  servingBasis?: '100g' | 'serving'
  /** Manufacturer serving size in g/ml when declared. */
  servingGrams?: number | null
  /** Per-serving values for packaged products (manufacturer-declared). */
  perServing?: Nutrition
  /** Where the nutrition values came from. */
  provenance?: Provenance
  /** Alternative dish names from recognition (Malay/Chinese/English). */
  alternativeNames?: string[]
  /** Recognition uncertainty reported by the vision model. */
  recognitionUncertainty?: 'low' | 'medium' | 'high'
  servingLabel: string
  cookingMethod: string
  ingredients: FoodIngredient[]
  /** Clarification questions to show the user (empty after refinement). */
  /** True when total sugar sums only from a subset of matched ingredients —
   *  displayed as "At least X g" rather than the complete total. */
  sugarAtLeast?: boolean
  /** Independent uncertainty classification per nutrient. */
  nutrientUncertainty?: Array<{
    nutrient: string
    value: number | null
    uncertainty: 'low' | 'moderate' | 'high' | 'unknown'
    reason: string
  }>
  questions: string[]
  /** Structured clarification metadata (affected ingredient, reason,
   *  options, what the answer changes). */
  questionDetails?: Array<{
    question: string
    ingredient: string | null
    reason: string
    options: string[]
    affects: string
  }>
  /** 'known' when the cooking method was identified, else 'unknown'. */
  preparationCertainty?: 'known' | 'unknown'
  /** 'estimated' when all portion weights are present, else 'unknown'. */
  portionCertainty?: 'estimated' | 'unknown'
  /** Human-readable reasons for any uncertainty. */
  uncertaintyReasons?: string[]
  nutritionPerServing: Nutrition
  /** USDA reference descriptions actually matched. */
  sources: string[]
  matchedIngredients: number
  totalIngredients: number
  /** Ingredient names the lookup could not match (manual search suggested). */
  unmatchedIngredients?: string[]
  apiErrors?: string[]
  /** Per-ingredient notes explaining excluded/unmatched components. */
  partialNotes?: string[]
  /** True when only some components matched — display "Partial Estimate". */
  partial?: boolean
  /** Fraction (0..1) of components contributing data. */
  coverage?: number
  /** Per-item matched-reference breakdown (reference, weight, kcal). */
  itemBreakdown?: Array<{
    name: string
    weightUsedG: number | null
    source: string | null
    kcalContribution: number | null
    sodiumContribution?: number | null
    per100g: Nutrition | null
  }>
  /** Composite confidence (match quality × portion certainty × completeness). */
  confidence?: { level: 'low' | 'medium' | 'high'; score: number; factors: string }
  uncertainty: 'high' | 'medium' | 'low'
  disclaimer: string
  model: string
}

export const portionOptions = [
  { id: 'half', label: '½ serving', multiplier: 0.5 },
  { id: 'one', label: '1 serving', multiplier: 1 },
  { id: 'one-half', label: '1½ servings', multiplier: 1.5 },
  { id: 'custom', label: 'Custom', multiplier: 1 },
] as const

export type PortionId = (typeof portionOptions)[number]['id']

/** Analyze failures so the UI can distinguish retryable vs. fatal errors. */
export class FoodAnalysisError extends Error {
  retryable: boolean
  constructor(message: string, retryable: boolean) {
    super(message)
    this.retryable = retryable
  }
}

// Validate runtime JSON before the page renders it. Missing nutrient values are
// unknown, never zero; an entirely missing nutrition object is a server error.
const nutrientKeys = ['kcal', 'carbs', 'sugar', 'protein', 'fat', 'fibre', 'sodium', 'satfat', 'transfat', 'dietChol', 'freeSugar'] as const
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const textList = (v: unknown): string[] => Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
const numberOrNull = (v: unknown): number | null => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null
const textOr = (v: unknown, fallback: string): string => typeof v === 'string' && v.trim() ? v : fallback

function normalizeNutrition(v: Record<string, unknown>): Nutrition {
  return Object.fromEntries(nutrientKeys.map(key => [key, numberOrNull(v[key])])) as unknown as Nutrition
}

export function validateFoodAnalysis(value: unknown): FoodAnalysis {
  if (!isObject(value) || typeof value.foodName !== 'string' || !value.foodName.trim() || !Array.isArray(value.ingredients) || value.ingredients.length === 0 || !value.ingredients.every(i => isObject(i) && typeof i.name === 'string' && i.name.trim())) {
    throw new FoodAnalysisError('Could not interpret the photo. Try a clearer shot or enter the meal manually.', true)
  }
  if (!isObject(value.nutritionPerServing) || !nutrientKeys.some(key => Object.prototype.hasOwnProperty.call(value.nutritionPerServing, key))) {
    throw new FoodAnalysisError('The analysis service returned an incomplete nutrition response. Please retry later or enter the meal manually.', true)
  }
  const result = value as unknown as FoodAnalysis
  return {
    ...result,
    foodName: result.foodName.trim(),
    servingLabel: textOr(value.servingLabel, 'Estimated portion'),
    cookingMethod: textOr(value.cookingMethod, 'unknown'),
    ingredients: value.ingredients.map(i => ({
      name: i.name,
      portion_description: textOr(i.portion_description, 'unknown'),
      estimated_grams: numberOrNull(i.estimated_grams) || null,
      confidence: i.confidence === 'high' || i.confidence === 'medium' ? i.confidence : 'low',
    })),
    nutritionPerServing: normalizeNutrition(value.nutritionPerServing),
    perServing: isObject(value.perServing) ? normalizeNutrition(value.perServing) : undefined,
    sugarAtLeast: value.sugarAtLeast === true,
    nutrientUncertainty: Array.isArray(value.nutrientUncertainty)
      ? value.nutrientUncertainty.filter(u => isObject(u) && typeof u.nutrient === 'string').map(u => ({
          nutrient: u.nutrient,
          value: numberOrNull(u.value),
          uncertainty: ['low', 'moderate', 'high', 'unknown'].includes(String(u.uncertainty))
            ? (u.uncertainty as 'low' | 'moderate' | 'high' | 'unknown')
            : 'unknown',
          reason: textOr(u.reason, ''),
        }))
      : [],
    questions: textList(value.questions),
    questionDetails: Array.isArray(value.questionDetails) ? value.questionDetails.filter(q => isObject(q) && typeof q.question === 'string' && q.question.trim()).map(q => ({
      question: q.question,
      ingredient: typeof q.ingredient === 'string' ? q.ingredient : null,
      reason: textOr(q.reason, 'Affects the estimate'),
      options: textList(q.options),
      affects: textOr(q.affects, 'reference'),
    })) : [],
    sources: textList(value.sources),
    alternativeNames: textList(value.alternativeNames),
    uncertaintyReasons: textList(value.uncertaintyReasons),
    unmatchedIngredients: textList(value.unmatchedIngredients),
    apiErrors: textList(value.apiErrors),
    partialNotes: textList(value.partialNotes),
    itemBreakdown: Array.isArray(value.itemBreakdown) ? value.itemBreakdown.filter(b => isObject(b) && typeof b.name === 'string').map(b => ({
      ...b,
      name: b.name,
      weightUsedG: numberOrNull(b.weightUsedG),
      source: typeof b.source === 'string' ? b.source : null,
      kcalContribution: numberOrNull(b.kcalContribution),
      sodiumContribution: numberOrNull(b.sodiumContribution),
      per100g: isObject(b.per100g) ? normalizeNutrition(b.per100g) : null,
    })) : [],
    matchedIngredients: numberOrNull(value.matchedIngredients) ?? 0,
    totalIngredients: numberOrNull(value.totalIngredients) ?? value.ingredients.length,
    confidence: isObject(value.confidence) && ['low', 'medium', 'high'].includes(String(value.confidence.level)) ? result.confidence : undefined,
    uncertainty: value.uncertainty === 'low' || value.uncertainty === 'medium' ? value.uncertainty : 'high',
    disclaimer: textOr(value.disclaimer, 'Nutrition estimates are approximate; missing values are not zero.'),
    model: textOr(value.model, 'unknown'),
  }
}

const MAX_ATTEMPTS = 1 // avoid duplicate paid requests; users may retry explicitly

/**
 * Real analysis via the authenticated analyse-food Edge Function.
 * - `answers`: clarification answers → refines the estimate (no second
 *   vision call costs extra on the server unless the server decides so).
 * - `editedIngredients` + skipVision: re-compute nutrition from user-corrected
 *   ingredients entirely server-side, skipping ILMU Vision.
 */
export async function analyseMeal(options: {
  imageDataUrl: string
  consent: boolean
  answers?: Record<string, string> | null
  editedIngredients?: FoodIngredient[] | null
  /** Manual USDA references picked by the user for unmatched ingredients. */
  pickedRefs?: Record<string, { description: string; dataType: string; per100g: Nutrition }> | null
  foodName?: string | null
  skipVision?: boolean
}): Promise<FoodAnalysis> {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) throw new FoodAnalysisError('Please sign in again before scanning a meal.', false)

  // Demo mode (no backend configured): direct the user to manual entry
  // instead of producing a fabricated estimate.
  if (isDemo()) {
    throw new FoodAnalysisError(
      'AI meal analysis is not available in demo mode. Please use Manual Entry to log this meal.',
      false,
    )
  }

  let lastError: FoodAnalysisError | null = null
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const { data, error } = await supabase.functions.invoke('analyse-food', {
      body: {
        image: options.imageDataUrl,
        consent: options.consent,
        answers: options.answers ?? null,
        ingredients: options.editedIngredients ?? null,
        foodName: options.foodName ?? null,
        skipVision: options.skipVision ?? false,
        pickedRefs: options.pickedRefs ?? null,
      },
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!error) {
      return validateFoodAnalysis(data)
    }
    const ctx = (error as unknown as { context?: Response }).context
    const detail = ctx && typeof ctx.json === 'function' ? await ctx.clone().json().catch(()=>null) : null
    const serverMsg = typeof detail?.error === 'string' ? detail.error : ''
    // 429 (rate limit / vision busy) is retryable once; anything else is not.
    const retryable = ctx?.status === 429 || serverMsg.includes('busy') || serverMsg.includes('Too many')
    lastError = new FoodAnalysisError(
      serverMsg ||
        (retryable
          ? 'Analysis is busy. Please retry later.'
          : 'Analysis failed. Please try again later or enter the meal manually.'),
      retryable,
    )
    if (!retryable || attempt === MAX_ATTEMPTS) break
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw lastError ?? new FoodAnalysisError('Analysis failed.', false)
}

/**
 * Portion changes are scaled LOCALLY — no extra AI/USDA calls. Null nutrients
 * stay null (missing data is never treated as zero).
 */
export function scaleNutrition(nutrition: Nutrition, multiplier: number): Nutrition {
  const scale = (v: number | null | undefined) => (numberOrNull(v) === null ? null : Math.round(v! * multiplier * 10) / 10)
  return {
    kcal: numberOrNull(nutrition.kcal) === null ? null : Math.round(nutrition.kcal! * multiplier),
    carbs: scale(nutrition.carbs),
    sugar: scale(nutrition.sugar),
    protein: scale(nutrition.protein),
    fat: scale(nutrition.fat),
    fibre: scale(nutrition.fibre),
    sodium: scale(nutrition.sodium),
    satfat: scale(nutrition.satfat),
    transfat: nutrition.transfat == null ? null : scale(nutrition.transfat),
    dietChol: nutrition.dietChol == null ? null : Math.round(nutrition.dietChol * multiplier),
    freeSugar: nutrition.freeSugar == null ? null : scale(nutrition.freeSugar),
  }
}

export function nutritionSummary(nutrition: Nutrition, multiplier: number): string {
  const scaled = scaleNutrition(nutrition, multiplier)
  return scaled.kcal === null
    ? 'Energy estimate unavailable'
    : `${scaled.kcal} kcal estimated (reference database lookup)`
}

export interface FoodSearchHit {
  description: string
  dataType: string
  per100g: Nutrition
}

/**
 * Manual ingredient search against USDA reference data — used when automatic
 * matching fails so the user can pick the closest food themselves. Runs on
 * the same Edge Function (lookup-only; no ILMU Vision call, no credits).
 */
export async function searchReferenceFoods(query: string): Promise<FoodSearchHit[]> {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) throw new FoodAnalysisError('Please sign in first.', false)
  if (isDemo()) return [] // no reference database in demo mode
  const { data, error } = await supabase.functions.invoke('analyse-food', {
    body: { mode: 'search', query, consent: false },
    headers: { Authorization: `Bearer ${token}` },
  })
  if (error) {
    const ctx = (error as unknown as { context?: { error?: string } }).context
    throw new FoodAnalysisError(ctx?.error ?? 'Search failed. Please try again.', false)
  }
  return (data?.results ?? []) as FoodSearchHit[]
}

export interface BarcodeResult {
  found: boolean
  code?: string | null
  packageGrams?: number | null
  nutrition?: Nutrition
  name?: string
  brand?: string | null
  /** Full product name with flavour/variant, when distinguishable. */
  productName?: string | null
  /** Declared package quantity/size text, e.g. '79 g' or '5 x 79 g'. */
  packageQuantity?: string | null
  /** Ingredient list text from the product label, when present. */
  ingredientsText?: string | null
  /** Count of core nutrients declared on the product label (0-8). */
  nutrientsDeclared?: number
  /** Targeted clarification questions for this product category. */
  clarificationQuestions?: string[]
  /** True when fewer than half the core nutrients are declared on the label. */
  incompleteNutrition?: boolean
  servingBasis?: '100g' | 'serving'
  servingG?: number | null
  per100?: Nutrition
  perServing?: Nutrition
  provenance?: Provenance
  source?: string
}

/** Look up a packaged product by barcode (Open Food Facts, no AI credits). */
async function invokeProduct<T>(body:Record<string,unknown>):Promise<T> {
  const {data:sessionData}=await supabase.auth.getSession()
  const token=sessionData.session?.access_token
  if(!token || isDemo())throw new FoodAnalysisError('Please sign in to use product lookup.',false)
  const {data,error}=await supabase.functions.invoke('analyse-food',{body,headers:{Authorization:'Bearer '+token}})
  if(error){const ctx=(error as unknown as {context?:Response}).context;const detail=ctx&&typeof ctx.json==='function'?await ctx.clone().json().catch(()=>null):null;throw new FoodAnalysisError(detail?.error??'Product lookup failed. Please try again.',false)}
  return data as T
}
export async function lookupBarcode(barcode:string):Promise<BarcodeResult>{return invokeProduct({mode:'barcode',barcode})}
export async function searchProducts(query:string):Promise<BarcodeResult[]>{const r=await invokeProduct<{results:BarcodeResult[]}>({mode:'product-search',query});return r.results??[]}
export async function scanNutritionLabel(image:string):Promise<{name:string|null,basis:'100g'|'serving'|null,servingG:number|null,nutrition:Nutrition}>{return invokeProduct({mode:'nutrition-label',image,consent:true})}

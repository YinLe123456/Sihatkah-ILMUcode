import { useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import {
  Camera,
  ChevronLeft,
  ImagePlus,
  RefreshCcw,
  ScanLine,
  Sparkles,
  Trash2,
  Plus,
  X,
  Wheat,
  Candy,
  Drumstick,
  Droplet,
  Leaf,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import TextInput from '../components/TextInput'
import { useOnboarding } from '../state/OnboardingContext'
import { useRecords } from '../state/RecordsContext'
import { useRecording } from '../state/RecordingContext'
import {
  analyseMeal,
  FoodAnalysisError,
  portionOptions,
  scaleNutrition,
  type FoodAnalysis,
  type FoodIngredient,
  type PortionId,
} from '../services/foodAnalysis'
import { compressImage } from '../services/deviceAnalysis'
import ManualReferencePicker, { type PickedReference } from '../components/ManualReferencePicker'
import { lookupBarcode, searchProducts, scanNutritionLabel, type BarcodeResult, type Nutrition } from '../services/foodAnalysis'

const nutritionIcons: { key: string; label: string; unit: string; icon: LucideIcon }[] = [
  { key: 'carbs', label: 'Carbohydrates', unit: 'g', icon: Wheat },
  { key: 'sugar', label: 'Total sugar', unit: 'g', icon: Candy },
  { key: 'protein', label: 'Protein', unit: 'g', icon: Drumstick },
  { key: 'fat', label: 'Fat', unit: 'g', icon: Droplet },
  { key: 'fibre', label: 'Fibre', unit: 'g', icon: Leaf },
  { key: 'sodium', label: 'Sodium', unit: 'mg', icon: Droplet },
] as const

const mealCategories = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const

const captureTips = [
  'Include every plate, side dish and drink in the frame',
  'Use natural light where possible',
  'Hold the camera about 30 cm above the food',
]

const nowTime = () =>
  new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

type Step = 'capture' | 'analysing' | 'clarifications' | 'results'

/** Lightweight food plate illustration for the scanning area. */
function FoodPlateIllustration() {
  return (
    <svg viewBox="0 0 140 100" className="mx-auto block h-36" aria-hidden="true">
      <circle cx="20" cy="18" r="12" fill="#FFF9F4" opacity="0.8" />
      <circle cx="122" cy="80" r="14" fill="#E3EFF8" />
      {/* plate */}
      <ellipse cx="70" cy="54" rx="44" ry="22" fill="#FFF9F4" stroke="#35658F" strokeWidth="4" />
      {/* rice mound */}
      <ellipse cx="52" cy="46" rx="16" ry="9" fill="#FFF9F4" stroke="#E2AC8C" strokeWidth="2" />
      {/* fried chicken */}
      <path d="M76 40c8-2 14 4 12 10s-12 8-18 4 0-12 6-14z" fill="#F2C5AC" />
      {/* egg + sambal */}
      <circle cx="88" cy="56" r="6" fill="#FFF9F4" stroke="#E2AC8C" strokeWidth="2" />
      <ellipse cx="62" cy="58" rx="8" ry="5" fill="#C25E4C" opacity="0.85" />
      {/* cucumber */}
      <rect x="34" y="56" width="14" height="5" rx="2.5" fill="#8FBF9F" />
    </svg>
  )
}

export default function FoodScanPage() {
  const navigate = useNavigate()
  const { profile, targets, targetsLoading } = useOnboarding()
  const { addRecord, records } = useRecords()
  const { setSheetOpen: setRecording } = useRecording()
  const [step, setStep] = useState<Step>('capture')
  const [image, setImage] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<FoodAnalysis | null>(null)
  const [statusIndex, setStatusIndex] = useState(0)
  const [consent, setConsent] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [refining, setRefining] = useState(false)
  const [portion, setPortion] = useState<PortionId>('one')
  const [customMultiplier, setCustomMultiplier] = useState(1)
  // Food-aware household portion unit (pieces/slices/bowls/cups/tbsp/packets).
  // Multiplier = units × gramsPerUnit ÷ reference serving grams.
  const [portionUnit, setPortionUnit] = useState<string>('')
  const [portionUnitsCount, setPortionUnitsCount] = useState(1)
  const [portionGrams, setPortionGrams] = useState('')
  const [clarifications, setClarifications] = useState<Record<string, string>>({})
  const [ingredients, setIngredients] = useState<{ name: string; portion: string; grams: string }[]>([])
  const [pickedRefs, setPickedRefs] = useState<Record<string, PickedReference>>({})
  const [barcode, setBarcode] = useState('')
  const [barcodeMsg, setBarcodeMsg] = useState<string | null>(null)
  const [barcodeLoading, setBarcodeLoading] = useState(false)
  const [packageFraction, setPackageFraction] = useState('')
  const [productQuery, setProductQuery] = useState('')
  const [productHits, setProductHits] = useState<BarcodeResult[]>([])
  const [labelOpen, setLabelOpen] = useState(false)
  const [labelName, setLabelName] = useState('')
  const [labelBasis, setLabelBasis] = useState<'100g'|'serving'|''>('')
  const [labelWeight, setLabelWeight] = useState('')
  const [labelPackage, setLabelPackage] = useState('')
  const [labelFields, setLabelFields] = useState<Record<string,string>>({})
  const [labelConsent, setLabelConsent] = useState(false)
  const [labelPhoto, setLabelPhoto] = useState<File|null>(null)
  const [labelLoading, setLabelLoading] = useState(false)
  const [labelError, setLabelError] = useState<string|null>(null)
  const [labelScanned, setLabelScanned] = useState(false)
  const [newIngredient, setNewIngredient] = useState('')
  const [mealCategory, setMealCategory] = useState<(typeof mealCategories)[number]>('Lunch')
  const [mealName, setMealName] = useState('')
  const [mealNotes, setMealNotes] = useState('')
  const [mealDate, setMealDate] = useState(todayIso())
  const [mealTime, setMealTime] = useState(nowTime())
  const [linkGlucose, setLinkGlucose] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [scanId, setScanId] = useState(() => crypto.randomUUID())

  const analysisInFlight = useRef(false)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  const statuses = ['Identifying food items…', 'Estimating portions…', 'Matching reference nutrition data…']
  const statusIdx = Math.min(statusIndex, statuses.length - 1)

  const glucoseRecords = records.filter((r) => r.category === 'glucose' && r.date === mealDate)
  const beforeGlucose = glucoseRecords.find((r) => r.context?.toLowerCase().includes('before'))
  const afterGlucose = glucoseRecords.find((r) => r.context?.toLowerCase().includes('after'))

  const recordedMeals = records.filter(r => r.date === mealDate && r.category === 'meal')
  const knownTotal = (key: keyof import('../state/RecordsContext').MealNutrition): number | null => {
    if (recordedMeals.length === 0) return 0
    // Sum only the meals that HAVE this nutrient; unknown values are excluded
    // (never counted as zero), so partial data still yields a partial total.
    const vals = recordedMeals.map(r=>r.nutrition?.[key])
    const known = vals.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    if (known.length === 0) return null
    return known.reduce((a,b)=>a+b,0)
  }

  const multiplier =
    portion === 'half'
      ? 0.5
      : portion === 'one-half'
        ? 1.5
        : portion === 'custom'
          ? customMultiplier
          : 1

  // Reference serving grams from the analysis serving label (e.g. "1 plate
  // (~350 g)") or the ingredient weights — used for unit/weight conversion.
  const referenceServingGrams = (() => {
    const weights = analysis?.ingredients ?? []
    if (weights.length && weights.every(i => i.estimated_grams != null && i.estimated_grams > 0)) return weights.reduce((sum, i) => sum + (i.estimated_grams ?? 0), 0)
    return 0
  })()

  // Household unit suggestions based on the detected food category/name.
  const portionUnitOptions: { label: string; grams: number }[] = (() => {
    const name = (analysis?.foodName ?? '').toLowerCase()
    const ref = referenceServingGrams || 300
    const cat = analysis?.foodCategory ?? 'meal'
    const opt = (label: string, grams: number) => ({ label, grams })
    if (cat === 'beverage') return [opt('cup', 240), opt('small cup', 180), opt('glass', 300), opt('bottle', 500)]
    if (cat === 'packaged_snack') return []
    if (/rice|noodle|laksa|mee|kuey|biryani|porridge/.test(name)) return [opt('bowl', 350), opt('plate', 400), opt('half bowl', 175)]
    if ((analysis?.ingredients.length ?? 0) > 1) return []
    if (/roti|bread|canai|toast|sandwich/.test(name)) return [opt('piece', 100), opt('slice', 40), opt('2 pieces', 200)]
    if (/egg|telur/.test(name)) return [opt('piece', 55), opt('2 eggs', 110)]
    if (/cake|dessert|ice cream|pudding/.test(name)) return [opt('slice', 90), opt('scoop', 70), opt('piece', 80)]
    if (/chocolate|biscuit|chip|cracker|snack/.test(name)) return [opt('piece', 15), opt('small pack', 40), opt('3 pieces', 45)]
    if (/apple|banana|orange|fruit|pisang|epal/.test(name)) return [opt('piece', 120), opt('half', 60), opt('cup of slices', 150)]
    if (/soup|laksa|curry/.test(name)) return [opt('bowl', 400), opt('half bowl', 200)]
    if (/satay|fritter| Nugget|kuih/.test(name)) return [opt('piece', 40), opt('3 pieces', 120), opt('5 pieces', 200)]
    return [opt('plate', 350), opt('bowl', 300), opt('half portion', 175), opt('serving', ref)]
  })()

  const scaled = analysis ? scaleNutrition(analysis.nutritionPerServing, multiplier) : null
  const labelNutrients = [{key:'kcal',label:'Energy (kcal)'}, ...nutritionIcons.map(({key,label,unit})=>({key,label:`${label} (${unit})`})), {key:'satfat',label:'Saturated fat (g)'}]
  const hasNutrition = (n?: Nutrition|null) => !!n && Object.values(n).some(v=>typeof v==='number' && Number.isFinite(v) && v>=0)
  function startLabel(r?:Partial<BarcodeResult>) {
    setLabelName(r?.productName ?? r?.name ?? productQuery)
    setLabelBasis('')
    setLabelWeight(r?.servingG ? String(r.servingG) : '')
    setLabelPackage(r?.packageGrams ? String(r.packageGrams) : '')
    setLabelFields({});setLabelError(null);setLabelPhoto(null);setLabelConsent(false);setLabelScanned(false);setLabelOpen(true)
  }
  function useProduct(r:BarcodeResult, fromLabel=false) {
    // Explicitly choose the same basis for both nutrition and quantity.
    const basis=r.servingBasis==='serving'?'serving':'100g'
    const preferred=r.nutrition ?? (basis==='serving'?r.perServing:r.per100)
    const nutrients=preferred
    if(!hasNutrition(nutrients)) {setBarcodeMsg('Product identified, but nutrition is missing. Scan or enter the package nutrition label.');startLabel(r);const query=[r.productName??r.name,r.brand].filter(Boolean).join(' ');if(query.trim()){setProductQuery(query);void searchProducts(query).then(h=>setProductHits(h.filter(p=>p.code!==r.code))).catch(()=>{/* label fallback remains available */})}return}
    const weight=basis==='100g'?100:(r.servingG??null)
    const product:FoodAnalysis={foodName:r.name??'Packaged product',foodCategory:'packaged_snack',brand:r.brand??null,packageQuantity:r.packageQuantity??null,packageGrams:r.packageGrams??null,servingBasis:basis,servingGrams:r.servingG??null,servingLabel:basis==='100g'?'Reference: per 100 g/ml':'Reference: per serving',cookingMethod:'Packaged product',ingredients:[{name:r.name??'Packaged product',portion_description:basis==='100g'?'100 g/ml':'1 declared serving',estimated_grams:weight,confidence:'medium'}],questions:[],nutritionPerServing:nutrients!,sources:[r.source??'Product nutrition label'],matchedIngredients:1,totalIngredients:1,provenance:fromLabel?'user':r.provenance??'manufacturer',partial:false,uncertainty:'medium',disclaimer:'Confirm the product and amount consumed. Unknown nutrients are not zero.',model:'barcode-lookup'}
    setImage(null);setScanId(crypto.randomUUID());setSaved(false);setSaveError(null);setClarifications({});setPickedRefs({});setAnalysis(product);setIngredients(product.ingredients.map(i=>({name:i.name,portion:i.portion_description,grams:i.estimated_grams==null?'':String(i.estimated_grams)})));setMealName(product.foodName);setPortion('one');setCustomMultiplier(1);setPackageFraction('');setPortionUnit('');setPortionGrams('');setStep('results');setBarcodeMsg(null);setLabelOpen(false)
  }
  async function readPackageLabel() {
    if(!labelPhoto || !labelConsent)return
    setLabelLoading(true);setLabelError(null)
    try {
      if(labelPhoto.size>20*1024*1024)throw new Error('Please choose an image under 20 MB.')
      const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(labelPhoto)})
      const parsed=await scanNutritionLabel(await compressImage(data))
      setLabelName(v=>v.trim()?v:parsed.name??'');setLabelBasis(parsed.basis??'');setLabelWeight(parsed.servingG?String(parsed.servingG):'');setLabelFields(Object.fromEntries(Object.entries(parsed.nutrition).filter(([,v])=>typeof v==='number').map(([k,v])=>[k,String(v)])));setLabelScanned(true)
    }catch(e){setLabelError(e instanceof Error?e.message:'Unable to read label. Enter the printed values manually.')}
    finally{setLabelLoading(false)}
  }
  function confirmPackageLabel() {
    if(!labelName.trim() || !labelBasis){setLabelError('Enter the product name and confirm the printed nutrition basis.');return}
    const read=(key:string)=>{const v=labelFields[key]?.trim();return v && Number.isFinite(Number(v)) && Number(v)>=0?Number(v):null}
    const nutrition:Nutrition={kcal:read('kcal'),carbs:read('carbs'),sugar:read('sugar'),protein:read('protein'),fat:read('fat'),fibre:read('fibre'),sodium:read('sodium'),satfat:read('satfat'),freeSugar:null}
    if(!hasNutrition(nutrition)){setLabelError('Enter at least one readable nutrition value.');return}
    if((nutrition.sugar!=null&&nutrition.carbs!=null&&nutrition.sugar>nutrition.carbs)||(nutrition.satfat!=null&&nutrition.fat!=null&&nutrition.satfat>nutrition.fat)){setLabelError('Check the printed values: sugar cannot exceed carbohydrates, and saturated fat cannot exceed total fat.');return}
    const weight=Number(labelWeight),pack=Number(labelPackage)
    useProduct({found:true,name:labelName.trim(),nutrition,servingBasis:labelBasis,servingG:weight>0&&Number.isFinite(weight)?weight:null,packageGrams:pack>0&&Number.isFinite(pack)?pack:null,provenance:'user',source:labelScanned?'User-reviewed nutrition label (AI extraction)':'User-entered nutrition label'},true)
  }

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setImage(reader.result as string)
      setErrorMsg(null)
      setPickedRefs({})
      setIngredients([])
      setSaved(false)
      setScanId(crypto.randomUUID())
      setClarifications({})
      setPortion('one')
      setCustomMultiplier(1)
      setAnalysis(null)
      setStep('capture')
    }
    reader.readAsDataURL(file)
    // Allow re-selecting the same file later.
    event.target.value = ''
  }

  /** Compress, then run the real analysis via the authenticated Edge Function. */
  async function runAnalysis(options?: {
    answers?: Record<string, string> | null
    editedIngredients?: FoodIngredient[] | null
    skipVision?: boolean
    pickedRefs?: Record<string, PickedReference> | null
  }) {
    if ((!image && !options?.skipVision) || analysisInFlight.current) return
    analysisInFlight.current = true
    const previousStep = step
    setSaveError(null)
    setStep('analysing')
    setStatusIndex(0)
    setErrorMsg(null)
    const tick = window.setInterval(() => setStatusIndex((i) => i + 1), 1200)
    try {
      const compressed = options?.skipVision ? '' : await compressImage(image!)
      const result = await analyseMeal({
        imageDataUrl: compressed,
        consent: true,
        answers: options?.answers ?? null,
        editedIngredients: options?.editedIngredients ?? null,
        skipVision: options?.skipVision ?? false,
        pickedRefs: options?.pickedRefs ?? null,
        foodName: options?.skipVision ? analysis?.foodName : null,
      })
      if(result.model==='barcode-lookup' && !hasNutrition(result.nutritionPerServing)){startLabel({name:result.foodName});setStep('capture');return}
      setAnalysis(result)
      setIngredients(
        result.ingredients.map((i) => ({ name: i.name, portion: i.portion_description, grams: i.estimated_grams == null ? '' : String(i.estimated_grams) })),
      )
      if (!options?.skipVision && !options?.answers) setMealName(result.foodName)
      // Mandatory clarification stage: when the AI flagged uncertain
      // preparation/portion details, questions are shown BEFORE any
      // nutritional results. Skip only when the user chooses to.
      const hasQuestions =
        result.questions.length > 0 ||
        (result.questionDetails?.length ?? 0) > 0
      setStep(hasQuestions && !options?.answers ? 'clarifications' : 'results')
    } catch (err) {
      const message =
        err instanceof FoodAnalysisError
          ? err.message
          : 'Analysis failed. Please try again or enter the meal manually.'
      setErrorMsg(message)
      setStep(previousStep === 'results' || previousStep === 'clarifications' ? previousStep : 'capture')
    } finally {
      window.clearInterval(tick)
      analysisInFlight.current = false
    }
  }

  /** Apply clarification answers → refine via a fresh (consented) analysis. */
  function refineWithAnswers() {
    setRefining(true)
    void runAnalysis({ answers: clarifications }).finally(() => setRefining(false))
  }

  /** Re-estimate nutrition from the user-corrected ingredient list only —
      no vision call, no image sent. */
  function recomputeFromEditedIngredients() {
    if (!analysis) return
    const edited: FoodIngredient[] = ingredients.map((i) => ({
      name: i.name,
      portion_description: i.portion,
      estimated_grams: Number(i.grams) > 0 && Number(i.grams) < 5000 ? Number(i.grams) : null,
      confidence: 'high' as const,
    }))
    setRefining(true)
    void runAnalysis({ editedIngredients: edited, skipVision: true, pickedRefs }).finally(() =>
      setRefining(false),
    )
  }

  function removeIngredient(index: number) {
    setIngredients((prev) => prev.filter((_, i) => i !== index))
  }

  function addIngredient() {
    if (!newIngredient.trim()) return
    setIngredients((prev) => [...prev, { name: newIngredient.trim(), portion: 'as served', grams: '' }])
    setNewIngredient('')
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    if (!analysis || saving) return
    if (!hasNutrition(analysis.nutritionPerServing)) {setSaveError('Complete the nutrition information before saving.');return}
    const edited = ingredients.length !== analysis.ingredients.length || ingredients.some((i,j)=> i.name !== analysis.ingredients[j]?.name || (i.grams === '' ? null : Number(i.grams)) !== analysis.ingredients[j]?.estimated_grams)
    if (edited) { setSaveError('Please recalculate nutrition after changing ingredients or weights.'); return }
    setSaveError(null)
    const marker = scanId
    // Prevent duplicate meal submissions.
    if (records.some((r) => r.nutrition?.scanId === marker)) {
      setSaved(true)
      return
    }
    const scaledNow = scaleNutrition(analysis.nutritionPerServing, multiplier)
    // Approximate energy from macros when all three exist and reference kcal
    // is missing (4/4/9 kcal per gram). Sugar is part of carbs, never extra.
    const displayKcal =
      scaledNow.kcal ??
      (scaledNow.carbs !== null && scaledNow.protein !== null && scaledNow.fat !== null
        ? Math.round(scaledNow.carbs * 4 + scaledNow.protein * 4 + scaledNow.fat * 9)
        : null)
    setSaving(true)
    const ok = await addRecord({
      date: mealDate,
      time: mealTime,
      category: 'meal',
      title: mealName || analysis.foodName,
      value: displayKcal === null
        ? 'Energy unavailable'
        : analysis.partial
          ? `${displayKcal} kcal — Partial estimate`
          : `${displayKcal} kcal`,
      unit: '',
      description:
        `${ingredients.map((i) => i.name).join(', ') || 'meal'} · ` +
        `${portionOptions.find((p) => p.id === portion)?.label ?? '1 serving'} · ` +
        (displayKcal !== null
          ? `${analysis.partial ? 'partial est.' : 'est.'} ${displayKcal} kcal (food references)`
          : 'energy estimate unavailable') +
        (analysis.uncertainty !== 'low' ? ` · uncertainty ${analysis.uncertainty}` : ''),
      context: `${mealCategory}${mealNotes ? ` · ${mealNotes}` : ''}${analysis.model==='barcode-lookup' ? ` · consumed ${referenceServingGrams>0 ? (referenceServingGrams*multiplier).toFixed(1)+' g/ml' : multiplier+' serving(s)'}` : ''}`,
      method: analysis.provenance==='user' ? 'manual' : 'ai',
      nutrition: {
        // Partial estimates keep their AVAILABLE per-nutrient values; only
        // genuinely missing nutrients stay null. Macro-derived approximate
        // energy is used when reference kcal is missing.
        kcal: displayKcal,
        carbs: scaledNow.carbs,
        sugar: scaledNow.sugar,
        protein: scaledNow.protein,
        fat: scaledNow.fat,
        fibre: scaledNow.fibre,
        sodium: scaledNow.sodium,
        satfat: scaledNow.satfat,
        freeSugar: scaledNow.freeSugar ?? null,
        partial: analysis.partial,
        reliable: !analysis.partial && analysis.confidence?.level !== 'low' && !/recipe-based estimate|unverified estimate|generic estimate/i.test(analysis.sources.join(' ')),
        sources: analysis.sources,
        scanId: marker,
        clarifications: Object.keys(clarifications).length ? clarifications : undefined,
      },
    })
    setSaving(false)
    if (!ok) { setSaveError('Could not save this meal. Please retry.'); return }
    setRecording(false)
    setSaved(true)
  }

  function resetAll() {
    setImage(null)
    setErrorMsg(null)
    setClarifications({})
    setIngredients([])
    setPickedRefs({})
    setScanId(crypto.randomUUID())
    setAnalysis(null)
    setStep('capture')
    setPortion('one')
    setMealName('')
    setPackageFraction('');setLabelOpen(false);setProductHits([]);setBarcodeMsg(null)
    setSaved(false)
  }

  const monitoring = profile.conditions
  const monitorsDiabetes = monitoring.includes('diabetes')
  const monitorsHypertension = monitoring.includes('hypertension')
  const monitorsCholesterol = monitoring.includes('cholesterol')

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      {/* Header */}
      <header
        className="bg-cream px-6 pb-3"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="Go back"
            onClick={() => navigate(-1)}
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card"
          >
            <ChevronLeft size={26} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <ScanLine size={26} strokeWidth={2} className="text-ocean-600" aria-hidden="true" />
          <span className="h-12 w-12" aria-hidden="true" />
        </div>
        <div className="mt-1 text-center">
          <p className="text-xs font-bold uppercase tracking-wide text-ocean-600">
            Smart Food Scan
          </p>
          <h1 className="mt-0.5 text-xl font-extrabold text-ink">Scan Your Meal</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Snap your meal. Understand what&apos;s on your plate.
          </p>
        </div>
      </header>

      <main className="flex min-w-0 flex-1 flex-col gap-5 px-4 pb-36 pt-2 sm:px-6">
        {errorMsg && step !== 'analysing' && (
          <p role="alert" className="break-words rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{errorMsg}</p>
        )}
        {step === 'capture' && (
          <>
            {/* Camera preview / image preview */}
            <section aria-label="Meal photo">
              {image ? (
                <div className="relative overflow-hidden rounded-card bg-white shadow-card">
                  <img
                    src={image}
                    alt="Your meal photo"
                    className="max-h-72 w-full object-cover"
                  />
                  <div className="flex gap-2 p-3">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ocean-50 px-3 text-sm font-bold text-ocean-600 hover:bg-ocean-100"
                    >
                      <RefreshCcw size={16} strokeWidth={2.2} aria-hidden="true" />
                      Retake
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ocean-50 px-3 text-sm font-bold text-ocean-600 hover:bg-ocean-100"
                    >
                      <ImagePlus size={16} strokeWidth={2.2} aria-hidden="true" />
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => setImage(null)}
                      aria-label="Remove photo"
                      className="inline-flex min-h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600"
                    >
                      <Trash2 size={16} strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative overflow-hidden rounded-card bg-peach-50 p-4">
                  <span className="absolute left-3 top-3 h-6 w-6 rounded-tl-xl border-l-[3px] border-t-[3px] border-ocean-600" aria-hidden="true" />
                  <span className="absolute right-3 top-3 h-6 w-6 rounded-tr-xl border-r-[3px] border-t-[3px] border-ocean-600" aria-hidden="true" />
                  <span className="absolute bottom-3 left-3 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px] border-ocean-600" aria-hidden="true" />
                  <span className="absolute bottom-3 right-3 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px] border-ocean-600" aria-hidden="true" />
                  <span className="absolute inset-x-6 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-ocean-600/60" aria-hidden="true" />
                  <FoodPlateIllustration />
                </div>
              )}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleImageChange}
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageChange}
              />
            </section>

            <div className="flex flex-col gap-3">
              <Button fullWidth onClick={() => cameraInputRef.current?.click()}>
                <span className="inline-flex items-center gap-2">
                  <Camera size={22} strokeWidth={2.2} aria-hidden="true" />
                  Take Photo
                </span>
              </Button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-ocean-50 text-lg font-bold text-ocean-600 transition-colors hover:bg-ocean-100"
              >
                <ImagePlus size={22} strokeWidth={2.2} aria-hidden="true" />
                Upload from Gallery
              </button>
            </div>

                        <details className="rounded-card bg-white p-4 shadow-card">
              <summary className="cursor-pointer text-sm font-bold text-ocean-600">
                Have a packaged product? Look up its barcode
              </summary>
              <div className="mt-3 flex flex-col gap-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="Type the barcode digits"
                    aria-label="Product barcode number"
                    className="min-h-12 flex-1 rounded-2xl border-2 border-hairline bg-white px-4 text-base text-ink focus:border-ocean-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={barcode.length < 8 || barcodeLoading}
                    onClick={() => {
                      setBarcodeLoading(true)
                      setBarcodeMsg('Searching…')
                      void lookupBarcode(barcode)
                        .then((r) => {
                          if (!r.found) {setBarcodeMsg('Product not found. Search by product name or scan its nutrition label.');startLabel();return}
                          useProduct(r)
                        })
                        .catch((e: unknown) => {
                          setBarcodeMsg(e instanceof Error ? e.message : 'Lookup failed.')
                        })
                        .finally(() => setBarcodeLoading(false))
                    }}
                    className="min-h-12 rounded-2xl bg-ocean-600 px-4 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {barcodeLoading ? 'Looking up…' : 'Look up'}
                  </button>
                </div>
                {barcodeMsg && <p className="text-xs font-bold text-ink-soft">{barcodeMsg}</p>}
              </div>
            </details>
            <details className="rounded-card bg-white p-4 shadow-card">
              <summary className="cursor-pointer text-sm font-bold text-ocean-600">Find a packaged product by name</summary>
              <h2 className="mt-2 text-base font-extrabold text-ink">Find a packaged product</h2>
              <div className="mt-2 flex gap-2"><input aria-label="Product name, brand and flavour" value={productQuery} onChange={e=>setProductQuery(e.target.value)} placeholder="e.g. MAGGI Kari 79 g" className="min-w-0 flex-1 rounded-xl border p-3 text-sm"/><button type="button" disabled={barcodeLoading||productQuery.trim().length<2} onClick={()=>{setBarcodeLoading(true);setBarcodeMsg(null);setProductHits([]);void searchProducts(productQuery).then(h=>{setProductHits(h);if(!h.length)setBarcodeMsg('No products found. Scan the printed label instead.')}).catch(e=>setBarcodeMsg(e.message)).finally(()=>setBarcodeLoading(false))}} className="rounded-xl bg-ocean-600 px-3 text-sm font-bold text-white">Search</button></div>
              {barcodeMsg && <p className="mt-2 text-sm text-ink-soft">{barcodeMsg}</p>}
              {productHits.length>0 && <p className="mt-2 text-xs text-ink-soft">Select only the exact brand, flavour and package that matches yours.</p>}
              <div className="mt-2 flex flex-col gap-2">{productHits.map((r,i)=><button key={r.code??i} type="button" onClick={()=>{if(r.nutrientsDeclared){useProduct(r)}else{startLabel(r);setBarcodeMsg('Product identified. Please scan the printed label.')}}} className="rounded-xl border border-hairline p-3 text-left"><strong className="block text-sm">{r.name}</strong><span className="text-xs text-ink-soft">{r.packageQuantity??'Size not listed'} · {r.code??'Barcode unknown'} · {r.nutrientsDeclared? 'Nutrition available (may be incomplete)':'Label needed'}</span></button>)}</div>
              <button type="button" onClick={()=>startLabel()} className="mt-3 min-h-11 w-full rounded-xl border-2 border-ocean-600 text-sm font-bold text-ocean-600">Scan or enter nutrition label</button>
              {labelOpen && <div className="mt-3 flex flex-col gap-3 rounded-xl bg-ocean-50 p-3">
                <h3 className="font-extrabold">Nutrition label</h3>
                <p className="text-xs text-ink-soft">No label available? You can select a generic food reference. Its values are estimates, not verified brand nutrition.</p>
                <ManualReferencePicker ingredientName={labelName||productQuery||'packaged snack'} onPick={pick=>{useProduct({found:true,name:labelName.trim()||productQuery.trim()||pick.description,nutrition:pick.per100g,servingBasis:'100g',packageGrams:Number(labelPackage)>0?Number(labelPackage):null,provenance:'estimated',source:'Generic estimate (not brand-specific): '+pick.description})}}/>
                <label className="text-sm font-bold">Package label photo (optional)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setLabelPhoto(e.target.files?.[0]??null)} className="mt-1 block w-full text-xs"/></label>
                <label className="flex gap-2 text-sm"><input type="checkbox" checked={labelConsent} onChange={e=>setLabelConsent(e.target.checked)}/>I agree to send this label photo to ILMU AI for extraction.</label>
                <button type="button" disabled={!labelPhoto||!labelConsent||labelLoading} onClick={()=>void readPackageLabel()} className="rounded-xl bg-ocean-600 p-3 text-sm font-bold text-white disabled:opacity-50">{labelLoading?'Reading label…':'Read nutrition label'}</button>
                <p className="text-xs text-ink-soft">{labelScanned?'Verify every extracted value against your package.':'Enter the printed values. Leave unknown values blank.'} Use one column only; do not mix dry and prepared values.</p>
                <label className="text-sm font-bold">Product name<input className="mt-1 block w-full rounded-lg bg-white p-2" value={labelName} onChange={e=>setLabelName(e.target.value)}/></label>
                <label className="text-sm font-bold">Nutrition basis<select className="mt-1 block w-full rounded-lg bg-white p-2" value={labelBasis} onChange={e=>setLabelBasis(e.target.value as '100g'|'serving'|'')}><option value="">Select the printed basis</option><option value="100g">Per 100 g/ml</option><option value="serving">Per serving</option></select></label>
                <label className="text-sm font-bold">Serving weight/volume in g/ml (optional)<input type="number" min="0" className="mt-1 block w-full rounded-lg bg-white p-2" value={labelWeight} onChange={e=>setLabelWeight(e.target.value)}/></label>
                <label className="text-sm font-bold">Total package weight/volume in g/ml (optional)<input type="number" min="0" className="mt-1 block w-full rounded-lg bg-white p-2" value={labelPackage} onChange={e=>setLabelPackage(e.target.value)}/></label>
                <div className="grid grid-cols-2 gap-2">{labelNutrients.map(({key,label})=><label key={key} className="text-xs font-bold">{label}<input type="number" min="0" step="any" value={labelFields[key]??''} onChange={e=>setLabelFields(old=>({...old,[key]:e.target.value}))} className="mt-1 block w-full rounded-lg bg-white p-2"/></label>)}</div>
                {labelError&&<p role="alert" className="text-sm text-red-700">{labelError}</p>}
                <button type="button" disabled={labelLoading} onClick={confirmPackageLabel} className="rounded-xl bg-ocean-600 p-3 text-sm font-bold text-white">Confirm label &amp; calculate</button>
              </div>}
            </details>


<section aria-label="Capture tips" className="rounded-card bg-ocean-50 p-4">
              <h2 className="text-base font-extrabold text-ink">For a clear food photo</h2>
              <ul className="mt-2 space-y-1.5">
                {captureTips.map((tip) => (
                  <li key={tip} className="flex items-start gap-2 text-sm text-ink">
                    <Sparkles size={14} strokeWidth={2.2} className="mt-0.5 shrink-0 text-ocean-600" aria-hidden="true" />
                    {tip}
                  </li>
                ))}
              </ul>
            </section>

            {image && (
              <>
                <div className="rounded-2xl bg-amber-50 p-3">
                  <p className="text-sm font-extrabold text-amber-800">Confirm before processing</p>
                  <p className="mt-1 text-xs leading-snug text-amber-900">
                    Analysing sends this photo to ILMU Vision (credentials stay server-side). Photos
                    are processed in memory only and are not stored. Ingredient edits are
                    re-estimated locally without sending the photo again.
                  </p>
                </div>
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-1 h-6 w-6 shrink-0 accent-ocean-600"
                  />
                  <span className="text-sm font-bold text-ink">
                    I consent to this photo being processed to estimate my meal&apos;s nutrition.
                  </span>
                </label>
                <Button fullWidth disabled={!consent} onClick={() => void runAnalysis()}>
                  <span className="inline-flex items-center gap-2">
                    <Sparkles size={22} strokeWidth={2.2} aria-hidden="true" />
                    Analyse Meal
                  </span>
                </Button>

                <Link
                  to="/diary"
                  className="min-h-11 text-center text-sm font-bold text-ink-soft"
                >
                  Enter the meal manually in the diary instead
                </Link>
              </>
            )}
          </>
        )}

        {step === 'analysing' && (
          <section aria-label="Analysing your meal" className="min-w-0 rounded-card bg-white p-4 text-center shadow-card sm:p-8">
            {image && <div className="relative mx-auto shrink-0 overflow-hidden rounded-2xl bg-ocean-50" style={{ width: 144, maxWidth: '100%', aspectRatio: '1 / 1' }}>
              <img
                src={image}
                alt="Meal being analysed"
                className="block rounded-2xl"
                style={{ width: '100%', height: '100%', position: 'absolute', inset: 0, objectFit: 'contain' }}
              />
              <span
                className="absolute inset-x-0 top-0 h-1 animate-pulse rounded-full bg-ocean-600"
                style={{ top: '50%' }}
                aria-hidden="true"
              />
              <span
                className="absolute inset-0 animate-pulse rounded-2xl ring-4 ring-ocean-600/40"
                aria-hidden="true"
              />
            </div>}
            <div className="mx-auto mt-5 flex min-w-0 items-center justify-center gap-2">
              <Sparkles size={20} strokeWidth={2} className="text-ocean-600" aria-hidden="true" />
              <p className="text-lg font-extrabold text-ink">Analysing your meal…</p>
            </div>
            <div
              className="mx-auto mt-3 h-2 w-40 max-w-full overflow-hidden rounded-full bg-hairline"
              role="progressbar"
              aria-label="Analysis progress"
            >
              <div
                className="h-2 rounded-full bg-ocean-600 transition-all duration-700"
                style={{ width: `${Math.min(85, (statusIdx + 1) * 28)}%` }}
              />
            </div>
            <p className="mt-3 text-base font-bold text-ink-soft" aria-live="polite">
              {statuses[statusIdx]}
            </p>
            <p className="mt-4 text-xs font-bold text-ink-soft">
              {refining
                ? 'Refining your estimate…'
                : 'Real analysis via ILMU Vision + USDA FoodData Central reference data.'}
            </p>
          </section>
        )}

                {/* Step: clarifications — shown BEFORE results when the AI flagged
            uncertain preparation, portions or hidden ingredients. Answers
            re-run the analysis so they genuinely change the nutrition. */}
        {step === 'clarifications' && analysis && (
          <div className="flex flex-col gap-4">
            <section aria-label="Clarification questions" className="rounded-card bg-white p-4 shadow-card">
              <h2 className="text-lg font-extrabold text-ink">A few quick questions</h2>
              <p className="mt-1 text-sm leading-snug text-ink-soft">
                Before showing nutrition, a few details about{' '}
                <span className="font-extrabold text-ink">{analysis.foodName}</span> affect the
                result — preparation, portion and hidden ingredients aren&apos;t always visible in
                a photo. Pick an answer or choose &ldquo;Not sure&rdquo;.
              </p>
              <div className="mt-4 flex flex-col gap-4">
                {(analysis.questionDetails?.length
                  ? analysis.questionDetails.map((q, i) => ({
                      question: typeof q.question === 'string' ? q.question : 'Please confirm a detail',
                      ingredient: typeof q.ingredient === 'string' ? q.ingredient : null,
                      reason: typeof q.reason === 'string' ? q.reason : 'Affects the estimated values',
                      options: Array.isArray(q.options) && q.options.length > 0
                        ? q.options.map((o) => (typeof o === 'string' ? o : String(o)))
                        : ['Yes', 'No', 'Not sure'],
                      affects: typeof q.affects === 'string' ? q.affects : 'reference',
                      fallbackIndex: i,
                    }))
                  : analysis.questions.map((q, i) => ({
                      question: q, ingredient: null, reason: 'Affects the estimated values',
                      options: ['Yes', 'No', 'Not sure'], affects: 'reference', fallbackIndex: i,
                    }))
                ).map((q, qi) => (
                  <div key={q.question} className="rounded-2xl bg-ocean-50 p-4">
                    <p className="text-sm font-extrabold text-ink">{q.question}</p>
                    {q.ingredient && (
                      <p className="mt-0.5 text-xs font-bold text-ocean-600">
                        Affects: {q.ingredient}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-ink-soft">{q.reason}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {q.options.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() =>
                            setClarifications((prev) => ({ ...prev, [`q${qi}`]: `${q.question} → ${option}` }))
                          }
                          aria-pressed={clarifications[`q${qi}`] === `${q.question} → ${option}`}
                          className={`min-h-10 rounded-full border-2 px-3.5 text-sm font-bold transition-colors ${
                            clarifications[`q${qi}`] === `${q.question} → ${option}`
                              ? 'border-ocean-600 bg-ocean-600 text-white'
                              : 'border-hairline bg-white text-ink'
                          }`}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                    <input
                      aria-label={`Answer ${q.question}`}
                      placeholder="Or enter quantity / details"
                      className="mt-2 w-full rounded-xl border border-hairline bg-white p-2 text-sm"
                      onChange={(e) =>
                        setClarifications((prev) => ({ ...prev, [`q${qi}`]: `${q.question} → ${e.target.value}` }))
                      }
                    />
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs font-bold text-ink-soft">
                Skipping keeps the uncertainty — the estimate stays flagged as uncertain rather
                than pretending the details are known.
              </p>
              <div className="mt-3 flex flex-col gap-2">
                <Button
                  fullWidth
                  disabled={refining || Object.keys(clarifications).length === 0}
                  onClick={refineWithAnswers}
                >
                  {refining ? 'Recalculating with your answers…' : 'Apply Answers & Calculate Nutrition'}
                </Button>
                <Button fullWidth disabled={refining} onClick={() => setStep('results')} className="!bg-white !text-ocean-600 !border-2 !border-ocean-600">
                  Skip — show estimate as uncertain
                </Button>
              </div>
            </section>
          </div>
        )}

        {step === 'results' && analysis && scaled && (
          <form onSubmit={handleSave} className="flex flex-col gap-5">
            {/* Detected meal */}
            <section aria-label="Detected food" className="flex flex-col gap-3">
              {image && (
                <img
                  src={image}
                  alt="Your meal photo"
                  className="max-h-56 w-full rounded-card object-cover shadow-card"
                />
              )}
              <div className="rounded-card bg-white p-4 shadow-card">
                <p className="flex items-center gap-1.5 text-xs font-bold text-ink-soft">
                  <Sparkles size={14} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />
                  {analysis.model === 'barcode-lookup'
                    ? (analysis.provenance==='user'?'User-confirmed nutrition label':analysis.provenance==='estimated'?'Generic nutrition estimate · not brand-specific':'Packaged product · label data')
                    : `Detected via ILMU Vision${analysis.cookingMethod !== 'unknown' ? ` · ${analysis.cookingMethod}` : ''}`}
                </p>
                <h2 className="mt-1 text-xl font-extrabold text-ink">{analysis.foodName}</h2>
                {analysis.alternativeNames && analysis.alternativeNames.length > 0 && (
                  <p className="text-xs font-semibold text-ink-soft">
                    Also known as: {analysis.alternativeNames.join(' · ')}
                  </p>
                )}
                <p className="text-sm text-ink-soft">{analysis.servingLabel}</p>
              </div>
            </section>

            {/* Editable ingredients */}
            {analysis.model !== 'barcode-lookup' && <section aria-label="Ingredients" className="rounded-card bg-white p-4 shadow-card">
              <h2 className="text-base font-extrabold text-ink">Ingredients</h2>
              <p className="mt-0.5 text-xs font-bold text-ink-soft">
                Adjust each ingredient&apos;s weight, remove or add items — including cooking oil,
                sauces, sugar and seasonings. Totals recalculate locally.
              </p>
              <ul className="mt-2 flex flex-col gap-2">
                {ingredients.map((ing, i) => {
                  // Per-component match indicator: matched / unmatched / error.
                  const bd = analysis.itemBreakdown?.find((b) => b.name === ing.name)
                  const status = bd?.source ? 'matched' : bd ? (bd as { status?: string }).status ?? 'unmatched' : analysis.unmatchedIngredients?.includes(ing.name) ? 'unmatched' : 'matched'
                  return (
                  <li
                    key={`${ing.name}-${i}`}
                    className="flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-2xl bg-peach-50 px-3 py-2 text-sm font-bold text-ink"
                  >
                    <span
                      role="img"
                      aria-label={status === 'matched' ? 'Reference matched' : status === 'error' ? 'Reference lookup error' : 'No reference matched'}
                      title={status === 'matched' ? `Matched: ${bd?.source ?? ''}` : status === 'error' ? 'Reference lookup failed — try again' : 'No suitable reference found — pick one manually below'}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white ${status === 'matched' ? 'bg-ocean-600' : status === 'error' ? 'bg-amber-500' : 'bg-red-500'}`}
                    >
                      {status === 'matched' ? '✓' : status === 'error' ? '!' : '?'}
                    </span>
                    <span className="max-w-[10rem] truncate">
                      {ing.name}
                      <span className="ml-1 font-semibold text-ink-soft">· {ing.portion}</span>
                    </span>
                    <div className="ml-auto flex items-center gap-1 text-xs">
                      <button
                        type="button"
                        aria-label={`Decrease ${ing.name} weight`}
                        onClick={() => setIngredients(prev => prev.map((x, j) => j === i ? { ...x, grams: String(Math.max(0, (Number(x.grams) || 0) - 10)) } : x))}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white font-extrabold text-ocean-600 shadow-card"
                      >&minus;</button>
                      <input aria-label={`Weight of ${ing.name} in grams`} type="number" min="0" max="4999" value={ing.grams} onChange={e=>setIngredients(prev=>prev.map((x,j)=>j===i?{...x,grams:e.target.value,portion:e.target.value ? `${e.target.value} g` : 'unknown'}:x))} className="w-20 rounded-lg bg-white p-2 text-center" placeholder="?"/>
                      <button
                        type="button"
                        aria-label={`Increase ${ing.name} weight`}
                        onClick={() => setIngredients(prev => prev.map((x, j) => j === i ? { ...x, grams: String((Number(x.grams) || 0) + 10) } : x))}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white font-extrabold text-ocean-600 shadow-card"
                      >+</button>
                      <span>g</span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${ing.name}`}
                      onClick={() => removeIngredient(i)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-red-50 hover:text-red-600"
                    >
                      <X size={14} strokeWidth={2.4} aria-hidden="true" />
                    </button>
                    {status !== 'matched' && (
                      <ManualReferencePicker
                        ingredientName={ing.name}
                        onPick={(pick) => {
                          // Remember the manual reference; it is applied on
                          // the next recalculation via pickedRefs.
                          setPickedRefs((prev) => ({ ...prev, [ing.name]: pick }))
                        }}
                      />
                    )}
                  </li>
                  )
                })}
              </ul>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={newIngredient}
                  onChange={(e) => setNewIngredient(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addIngredient()
                    }
                  }}
                  placeholder="Add missing ingredient…"
                  aria-label="Add missing ingredient"
                  className="min-h-12 w-full rounded-2xl border-2 border-hairline bg-white px-4 text-base text-ink placeholder:text-ink-soft/70 focus:border-ocean-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addIngredient}
                  aria-label="Add ingredient"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ocean-600 text-white"
                >
                  <Plus size={22} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                onClick={recomputeFromEditedIngredients}
                disabled={refining}
                className="mt-3 min-h-11 w-full rounded-2xl border-2 border-ocean-600 text-sm font-bold text-ocean-600"
              >
                {refining ? 'Recalculating…' : 'Recalculate nutrition with these ingredients'}
              </button>
              <p className="mt-1 text-xs font-bold text-ink-soft">
                Recalculation uses regional and USDA reference data — the photo is not sent again.
              </p>
            </section>

            }
            {/* Portion confirmation */}
            <section aria-label="Portion size" className="rounded-card bg-white p-4 shadow-card">
              <h2 className="text-base font-extrabold text-ink">Portion size</h2>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {portionOptions.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => { setPackageFraction(''); setPortion(p.id); if (p.id !== 'custom') setCustomMultiplier(p.multiplier) }}
                    aria-pressed={portion === p.id}
                    className={`min-h-12 rounded-2xl border-2 px-2 text-sm font-bold transition-colors ${
                      portion === p.id
                        ? 'border-ocean-600 bg-ocean-50 text-ocean-600'
                        : 'border-hairline bg-white text-ink'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {portion === 'custom' && (
                <div className="mt-3">
                  <label htmlFor="custom-portion" className="mb-1.5 block text-sm font-bold text-ink">
                    Custom multiplier ({customMultiplier.toFixed(1)}×)
                  </label>
                  <input
                    id="custom-portion"
                    type="range"
                    min={Math.min(0.05,customMultiplier)}
                    max={Math.max(5,customMultiplier)}
                    step={0.05}
                    value={customMultiplier}
                    onChange={(e) => {setPackageFraction('');setCustomMultiplier(Number(e.target.value))}}
                    className="w-full accent-ocean-600"
                  />
                </div>
              )}
              <div className="mt-3 flex items-center justify-between rounded-2xl bg-ocean-50 p-3">
                <span className="text-sm font-bold text-ink">Servings</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease servings"
                    onClick={() => {
                      setPortion('custom')
                      setCustomMultiplier(Math.max(0.01, Math.round((multiplier - 0.25) * 100) / 100))
                    }}
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-xl font-extrabold text-ocean-600 shadow-card"
                  >
                    &minus;
                  </button>
                  <span className="w-14 text-center text-lg font-extrabold text-ink" aria-live="polite">
                    {multiplier}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase servings"
                    onClick={() => {
                      setPortion('custom')
                      setCustomMultiplier(Math.round((multiplier + 0.25) * 100) / 100)
                    }}
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-xl font-extrabold text-ocean-600 shadow-card"
                  >
                    <Plus size={20} strokeWidth={2.6} aria-hidden="true" />
                  </button>
                </div>
              </div>
              {/* Household portion units: suggested from the detected food.
                  Counting units converts to a multiplier using reference
                  serving weights — no AI call, all local. */}
              {portionUnitOptions.length > 0 && (
                <div className="mt-3 rounded-2xl bg-ocean-50 p-3">
                  <p className="text-xs font-extrabold text-ink-soft">Count by household unit</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {portionUnitOptions.map((u) => (
                      <button
                        key={u.label}
                        type="button"
                        onClick={() => { setPortionUnit(u.label); setPortion('custom') }}
                        aria-pressed={portionUnit === u.label}
                        className={`min-h-10 rounded-full border-2 px-3 text-xs font-bold transition-colors ${
                          portionUnit === u.label
                            ? 'border-ocean-600 bg-ocean-600 text-white'
                            : 'border-hairline bg-white text-ink'
                        }`}
                      >
                        {u.label}
                        <span className="ml-1 font-semibold opacity-80">≈{u.grams} g</span>
                      </button>
                    ))}
                  </div>
                  {portionUnit && (
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-xs font-bold text-ink">How many {portionUnit}?</span>
                      <button
                        type="button"
                        aria-label={`Decrease ${portionUnit} count`}
                        onClick={() => setPortionUnitsCount((v) => Math.max(0.5, v - 0.5))}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white font-extrabold text-ocean-600 shadow-card"
                      >
                        &minus;
                      </button>
                      <input
                        aria-label={`Number of ${portionUnit}`}
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={portionUnitsCount}
                        onChange={(e) => setPortionUnitsCount(Math.max(0.5, Number(e.target.value) || 0.5))}
                        className="w-16 rounded-lg bg-white p-2 text-center text-sm font-bold text-ink"
                      />
                      <button
                        type="button"
                        aria-label={`Increase ${portionUnit} count`}
                        onClick={() => setPortionUnitsCount((v) => Math.min(20, v + 0.5))}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white font-extrabold text-ocean-600 shadow-card"
                      >
                        <Plus size={16} strokeWidth={2.6} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const opt = portionUnitOptions.find((u) => u.label === portionUnit)
                          if (opt) {
                            const mult = Math.round(((portionUnitsCount * opt.grams) / referenceServingGrams) * 100) / 100
                            setCustomMultiplier(Math.min(5, Math.max(0.25, mult)))
                            setPortion('custom')
                          }
                        }}
                        className="ml-auto min-h-9 rounded-xl bg-ocean-600 px-3 text-xs font-bold text-white"
                      >
                        Apply
                      </button>
                    </div>
                  )}
                </div>
              )}
              {/* Direct weight entry: grams / millilitres */}
              <div className="mt-3 flex items-center gap-2">
                <label className="flex flex-1 items-center gap-1 text-xs font-bold text-ink">
                  Or enter total g/ml
                  <input
                    aria-label="Total consumed weight or volume"
                    type="number"
                    min="1"
                    max="4999"
                    placeholder="g"
                    value={portionGrams}
                    onChange={(e) => setPortionGrams(e.target.value)}
                    className="w-24 rounded-lg bg-ocean-50 p-2 text-center"
                  />
                  g
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const g = Number(portionGrams)
                    if (Number.isFinite(g) && g > 0 && referenceServingGrams > 0) {
                      const mult = g / referenceServingGrams
                      setCustomMultiplier(mult)
                      setPackageFraction('')
                      setPortion('custom')
                    }
                  }}
                  className="min-h-9 rounded-xl bg-ocean-600 px-3 text-xs font-bold text-white"
                >
                  Apply weight
                </button>
              </div>
              <p className="mt-2 text-xs font-bold text-ink-soft">
                Nutritional estimates update with your portion — calculated locally, no new AI
                analysis. Weight from a photo is always an estimate; enter a known weight when you
                have one.
              </p>
            </section>

            {/* Nutrition overview */}
            {analysis.model === 'barcode-lookup' && (
              <section aria-label="Packaged product consumption" className="rounded-card bg-white p-4 shadow-card">
                <h2 className="font-extrabold">How much did you consume?</h2>
                <p className="mt-1 text-xs text-ink-soft">Reference: {analysis.servingBasis==='serving'?'one printed serving':'100 g/ml'}. {referenceServingGrams>0?`Selected amount: ${(referenceServingGrams*multiplier).toFixed(1)} g/ml.`:`Selected amount: ${multiplier} serving(s).`}</p>
                {analysis.packageGrams && referenceServingGrams>0 ? <div className="mt-3 flex flex-wrap gap-2">{[['¼ package',.25],['½ package',.5],['¾ package',.75],['Whole package',1]].map(([label,f])=><button type="button" key={String(label)} aria-pressed={packageFraction===label} onClick={()=>{setPackageFraction(String(label));setCustomMultiplier(Number(f)*analysis.packageGrams!/referenceServingGrams);setPortion('custom')}} className="rounded-xl border border-ocean-600 px-3 py-2 text-sm font-bold text-ocean-600">{label}</button>)}</div>:<p className="mt-2 text-xs text-ink-soft">Package weight is unknown. Use the printed serving or enter a known consumed amount above.</p>}
                <button type="button" onClick={()=>{startLabel({name:analysis.foodName,servingG:analysis.servingGrams,packageGrams:analysis.packageGrams});setStep('capture')}} className="mt-3 min-h-11 w-full rounded-xl border border-ocean-600 text-sm font-bold text-ocean-600">Review or scan nutrition label</button>
              </section>
            )}
            {!hasNutrition(analysis.nutritionPerServing) && <section className="rounded-card bg-white p-4"><p className="font-bold">Nutrition could not be retrieved.</p><p className="text-sm text-ink-soft">Review ingredients or scan the printed label for packaged products. Missing data is not zero.</p><button type="button" className="mt-2 rounded-xl bg-ocean-600 p-3 text-white" onClick={()=>{startLabel({name:analysis.foodName});setStep('capture')}}>Scan or enter nutrition label</button></section>}

            <section aria-label="Nutritional information">
              <div className="rounded-card bg-peach-50 p-5 text-center">
                <p className="text-sm font-bold text-ink-soft">
                  {scaled.kcal === null
                    ? 'Unavailable'
                    : analysis.partial
                      ? 'Partial energy estimate'
                      : 'Estimated energy'}
                </p>
                <p className="mt-1 text-4xl font-extrabold text-ink">
                  {scaled.kcal === null ? (
                    <span className="text-2xl">Unavailable</span>
                  ) : (
                    scaled.kcal
                  )}
                  <span className="text-lg font-bold text-ink-soft"> kcal</span>
                </p>

              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {nutritionIcons.map(({ key, label, unit, icon: Icon }) => {
                  const raw = scaled[key as keyof typeof scaled]
                  const display = raw === null || raw === undefined ? 'Unavailable' : `${raw} ${unit}`
                  const partialSugar = key === 'sugar' && analysis.sugarAtLeast && raw !== null
                  return (
                    <div key={key} className="rounded-card bg-white p-4 shadow-card">
                      <span
                        className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600"
                        aria-hidden="true"
                      >
                        <Icon size={22} strokeWidth={2} />
                      </span>
                      <p className="text-sm font-semibold text-ink-soft">{label}</p>
                      <p className="mt-0.5 text-xl font-extrabold text-ink">
                        {partialSugar ? `At least ${raw}` : display}
                      </p>
                    </div>
                  )
                })}
                <div className="rounded-card bg-white p-4 shadow-card">
                  <span
                    className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600"
                    aria-hidden="true"
                  >
                    <Droplet size={22} strokeWidth={2} />
                  </span>
                  <p className="text-sm font-semibold text-ink-soft">Saturated fat</p>
                  <p className="mt-0.5 text-xl font-extrabold text-ink">
                    {scaled.satfat === null || scaled.satfat === undefined
                      ? 'Unavailable'
                      : `${scaled.satfat} g`}
                  </p>
                </div>
              </div>
            </section>

            {/* Improve Accuracy: surfaces the clarification stage again so users
                can confirm details that raise per-nutrient certainty */}
            {(analysis.questionDetails?.length ?? 0) > 0 || (analysis.questions.length ?? 0) > 0 ? (
              <button
                type="button"
                onClick={() => setStep('clarifications') }
                className="min-h-12 w-full rounded-2xl border-2 border-ocean-600 text-sm font-extrabold text-ocean-600"
              >
                Improve Accuracy — confirm preparation, portions &amp; hidden ingredients
              </button>
            ) : null}

            {/* Personalised awareness */}
            <section aria-label="Food and your health" className="rounded-card bg-ocean-50 p-4">
              <h2 className="text-base font-extrabold text-ink">Food and Your Health</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink">
                {monitorsDiabetes
                  ? 'Carbohydrates and sugar matter most for you. Recording meals alongside your blood glucose readings helps you and your care team compare patterns over time — a photo cannot measure your blood glucose.'
                  : monitorsHypertension
                    ? 'Keep an eye on sodium when estimates are available. Pairing meals with your blood pressure records helps reveal patterns — a photo cannot measure your blood pressure.'
                    : monitorsCholesterol
                      ? 'Saturated fat and fibre matter most for you. Recording meals alongside your lipid panel results helps reveal patterns over time — a photo cannot measure your cholesterol.'
                      : 'A balanced plate across the day supports general wellness. Recording meals helps you see your routine at a glance.'}
              </p>
              {monitorsDiabetes && scaled.carbs != null && scaled.carbs > 20 && (
                <div className="mt-3 rounded-2xl bg-white p-3" aria-label="Blood glucose awareness">
                  <p className="text-sm font-extrabold text-ink">Blood Glucose Awareness</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink">
                    Although this meal contains {scaled.sugar != null ? `only ${scaled.sugar} g of total sugar, it contains` : ''} about {Math.round(scaled.carbs)} g of
                    carbohydrates{scaled.sugar != null && scaled.sugar <= 5 ? ' (little of it as sugar)' : ''}. Digestible starch from
                    rice, noodles or bread breaks down into glucose and may raise your blood glucose after eating —
                    portion size matters as much as sugar.
                  </p>
                  <p className="mt-1 text-xs font-bold text-ink-soft">
                    A photograph cannot predict your blood glucose readings — compare with your records.
                  </p>
                </div>
              )}
              <p className="mt-2 text-xs font-bold text-ink-soft">
                General information only — not medical advice or a personalised diet.
              </p>
            </section>

            {/* Meal information */}
            <section aria-label="Meal information" className="rounded-card bg-white p-4 shadow-card">
              <h2 className="text-base font-extrabold text-ink">Meal information</h2>
              <fieldset className="mt-3">
                <legend className="mb-1.5 block text-sm font-bold text-ink">Meal category</legend>
                <div className="grid grid-cols-4 gap-2">
                  {mealCategories.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMealCategory(m)}
                      aria-pressed={mealCategory === m}
                      className={`min-h-11 rounded-2xl border-2 px-1 text-sm font-bold transition-colors ${
                        mealCategory === m
                          ? 'border-ocean-600 bg-ocean-600 text-white'
                          : 'border-hairline bg-white text-ink'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="mt-3">
                <TextInput
                  label="Meal name"
                  placeholder={analysis.foodName}
                  value={mealName}
                  onChange={(e) => setMealName(e.target.value)}
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <TextInput
                  label="Date"
                  type="date"
                  value={mealDate}
                  onChange={(e) => setMealDate(e.target.value)}
                />
                <TextInput
                  label="Meal time"
                  type="time"
                  value={mealTime}
                  onChange={(e) => setMealTime(e.target.value)}
                />
              </div>
              <div className="mt-3">
                <TextInput
                  label="Notes (optional)"
                  placeholder="Anything to remember about this meal"
                  value={mealNotes}
                  onChange={(e) => setMealNotes(e.target.value)}
                />
              </div>

              {/* Glucose linking */}
              <div className="mt-3 rounded-2xl bg-ocean-50 p-3">
                <label className="flex items-center justify-between gap-3">
                  <span className="text-sm font-bold text-ink">
                    Link glucose records
                    <span className="mt-0.5 block text-xs font-bold text-ink-soft">
                      Only actual recorded readings can be linked
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={linkGlucose}
                    onChange={(e) => setLinkGlucose(e.target.checked)}
                    className="h-7 w-7 accent-ocean-600"
                  />
                </label>
                {linkGlucose && (
                  <ul className="mt-2 space-y-1 text-sm font-bold text-ink">
                    <li>
                      Before meal:{' '}
                      {beforeGlucose
                        ? `${beforeGlucose.value} ${beforeGlucose.unit} at ${beforeGlucose.time}`
                        : 'No before-meal reading recorded'}
                    </li>
                    <li>
                      After meal:{' '}
                      {afterGlucose
                        ? `${afterGlucose.value} ${afterGlucose.unit} at ${afterGlucose.time}`
                        : 'No after-meal reading recorded'}
                    </li>
                  </ul>
                )}
              </div>
            </section>

            {/* If You Eat This Meal — projected daily progress */}
            {(() => {
              const refFor = (key: string) => targets.find(t=>t.key===key)?.value ?? null
              const dailyKcalTarget = refFor('calories')
              const reliable = !analysis.partial && analysis.confidence?.level !== 'low' && analysis.sources.length > 0 && !/recipe-based estimate|unverified estimate|generic estimate/i.test(analysis.sources.join(' ')) && recordedMeals.every(r=>r.nutrition && (r.method !== 'ai' || r.nutrition.reliable === true))
              const fields = [
                {label:'Energy', key:'kcal', targetKey:'calories', unit:'kcal'},
                {label:'Carbohydrates', key:'carbs', targetKey:'carbs', unit:'g'},
                {label:'Total sugar', key:'sugar', targetKey:'sugar', unit:'g'},
                {label:'Sodium', key:'sodium', targetKey:'sodium', unit:'mg'},
                {label:'Protein', key:'protein', targetKey:'protein', unit:'g'},
                {label:'Fat', key:'fat', targetKey:'fat', unit:'g'},
                {label:'Saturated fat', key:'satfat', targetKey:'satfat', unit:'g'},
                {label:'Fibre', key:'fibre', targetKey:'fibre', unit:'g'},
                {label:'Free sugar', key:'freeSugar', targetKey:'freeSugar', unit:'g'},
              ] as const
              const bars = fields.map(f=>{
                const previous = knownTotal(f.key)
                // Partial estimates still contribute their available values —
                // per-nutrient availability is independent of overall
                // confidence; unreliable totals only suppress warnings.
                const meal = scaled?.[f.key] ?? null
                const projected = previous === null || meal === null ? null : Math.round((previous+meal)*10)/10
                return {...f, projected, target:refFor(f.targetKey), previous, meal}
              })
              const amberAlerts = reliable && profile.nutritionAlerts !== false ? bars.flatMap(b=>{
                const target = targets.find(t=>t.key===b.targetKey)
                // Upper-limit nutrients: sodium/satfat always; sugar/carbs only
                // with explicit user or professional targets; free sugar uses
                // the auto WHO <10%-energy reference for everyone.
                const upper = b.targetKey==='sodium' || b.targetKey==='satfat' || b.targetKey==='freeSugar' || (['sugar','carbs'].includes(b.targetKey) && ['professional','user-defined'].includes(target?.source ?? ''))
                if (!upper || !b.target || b.projected===null || b.projected < b.target*0.8) return []
                // Already-exceeded daily totals cannot be brought below a limit by adding food.
                return [{title:`${b.label} ${b.projected>=b.target?'would reach or exceed':'approaching'} your reference`,body:`Projected recorded intake: ${b.projected} ${b.unit} / ${b.target} ${b.unit}. Estimates are approximate; review your portion if needed.`}]
              }) : []

              return (
                <>
                  {amberAlerts.length > 0 && (
                    <section aria-label="Personalised nutrition alerts">
                      <div className="flex flex-col gap-3">
                        {amberAlerts.map((a) => (
                          <div key={a.title} className="rounded-card border-l-4 border-amber-400 bg-amber-50 p-4">
                            <p className="flex items-center gap-1.5 text-sm font-extrabold text-amber-800">
                              <Sparkles size={15} strokeWidth={2.2} aria-hidden="true" />
                              {a.title}
                            </p>
                            <p className="mt-1 text-sm leading-snug text-amber-900">{a.body}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <section aria-label="If you eat this meal" className="rounded-card bg-white p-4 shadow-card">
                    <h2 className="text-base font-extrabold text-ink">If you eat this meal</h2>
                    <p className="mt-0.5 text-xs font-bold text-ink-soft">
                      Projected daily totals including this meal (from your confirmed records and
                      this estimate).
                    </p>
                    <div className="mt-3 flex flex-col gap-3">
                      {bars.map(({ label, projected, target, unit, previous, meal }) => {
                        const hasData = projected !== null
                        const pct = hasData && target && target > 0
                          ? Math.min(100, Math.round((projected / target) * 100))
                          : 0
                        // Total sugar is a partial sum — display as a floor.
                        const atLeast = label === 'Total sugar' && analysis.sugarAtLeast
                        return (
                          <div key={label}>
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="text-sm font-bold text-ink">
                                {label}
                                {atLeast && ' (at least)'}
                              </p>
                              <p className="shrink-0 text-sm font-extrabold text-ink">
                                {projected === null
                                  ? '—'
                                  : `${atLeast ? '≥ ' : ''}${projected} ${unit}`}
                                {target !== null && (
                                  <span className="font-semibold text-ink-soft"> / {target} {unit}</span>
                                )}
                              </p>
                            </div>
                            <p className="mt-1 text-xs text-ink-soft">
                              {projected === null
                                ? 'Insufficient nutrition data'
                                : `Recorded: ${previous === null ? 'unknown' : `${previous} ${unit}`} · This meal: ${meal === null ? 'unknown' : `${meal} ${unit}`}`}
                            </p>
                            {hasData && (
                              <div className="mt-1 h-2 w-full rounded-full bg-ocean-50">
                                <div
                                  className={`h-2 rounded-full transition-all ${reliable && target && pct >= 100 && amberAlerts.some(a=>a.title.startsWith(label)) ? 'bg-amber-500' : 'bg-ocean-600'}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                    {dailyKcalTarget === null && (
                      <p className="mt-2 text-xs font-bold text-ink-soft">
                        {targetsLoading ? 'Loading saved nutrition references…' : 'Energy reference unavailable; check your health profile or saved preferences.'}
                      </p>
                    )}
                  </section>
                </>
              )
            })()}

            {/* Save actions */}
            <div className="flex flex-col gap-3">
              {saveError && <p role="alert" className="text-sm text-red-700">{saveError}</p>}
              <Button type="submit" fullWidth disabled={saving || !hasNutrition(analysis.nutritionPerServing)}>
                {saving ? 'Saving…' : 'Confirm & Save Meal'}
              </Button>
              <button
                type="button"
                onClick={() => setStep('capture')}
                className="min-h-12 text-center text-base font-bold text-ocean-600"
              >
                Retake or Replace Photo
              </button>
              <button
                type="button"
                onClick={resetAll}
                className="min-h-12 text-center text-base font-bold text-ink-soft"
              >
                Scan Another Meal
              </button>
              <Link
                to="/diary"
                className="min-h-12 text-center text-base font-bold text-ink-soft"
              >
                Cancel
              </Link>
            </div>

            {saved && (
              <div
                role="status"
                className="animate-fade-in fixed inset-x-0 bottom-24 z-50 mx-auto w-max max-w-[90%] rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-white shadow-float"
              >
                Meal saved to your diary. Redirecting…
                <meta httpEquiv="refresh" content="1.5" />
              </div>
            )}
          </form>
        )}
      </main>
      <AutoRedirect when={saved} to="/diary" />
    </div>
  )
}

function AutoRedirect({ when, to }: { when: boolean; to: string }) {
  const navigate = useNavigate()
  if (when) {
    window.setTimeout(() => navigate(to, { replace: true }), 1500)
  }
  return null
}

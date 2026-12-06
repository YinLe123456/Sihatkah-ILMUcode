// Shared, deterministic parsing for Open Food Facts and nutrition-label results.
export type ProductNutrition = Record<'kcal'|'carbs'|'sugar'|'protein'|'fat'|'satfat'|'fibre'|'sodium'|'transfat'|'dietChol'|'freeSugar'|'addedSugar', number|null>
export interface OffProduct {
  code?: string; product_name?: string; product_name_en?: string; product_name_ms?: string; brands?: string;
  serving_quantity?: number|string; serving_size?: string; quantity?: string;
  ingredients_text?: string; nutriments?: Record<string, unknown>;
  product_quantity?: number|string; product_quantity_unit?: string; serving_quantity_unit?: string;
  nutrition_data_per?: string; nutrition_data_prepared_per?: string;
}
export const numberValue = (x: unknown): number|null => {
  if (typeof x !== 'number' && (typeof x !== 'string' || !/^\d+(?:[.,]\d+)?$/.test(x.trim()))) return null
  const n = Number(typeof x === 'string' ? x.trim().replace(',', '.') : x)
  return Number.isFinite(n) && n >= 0 ? n : null
}
export const coreKeys = ['kcal','carbs','sugar','protein','fat','satfat','fibre','sodium'] as const
export const nutritionCount = (n: ProductNutrition) => coreKeys.filter(k=>n[k] != null).length
const round = (n:number) => Math.round(n*10000)/10000
function massText(text: unknown): number|null {
  if(typeof text !== 'string') return null
  const multiple = text.match(/^\s*(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\s*$/i)
  const simple = text.match(/^\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\s*$/i)
  const match = multiple ?? simple
  if(!match) return null
  const n = Number(match[multiple?2:1]) * (multiple?Number(match[1]):1)
  const unit = match[multiple?3:2].toLowerCase()
  return n * (unit === 'kg'||unit==='l'?1000:unit==='cl'?10:1) || null
}
export function packageAmount(p:OffProduct): number|null {
  const unit = p.product_quantity_unit?.toLowerCase()
  const v = numberValue(p.product_quantity)
  if(v && unit && ['g','ml','kg','l','cl'].includes(unit)) return massText(`${v} ${unit}`)
  return massText(p.quantity)
}
export function offNutrients(p:OffProduct) {
  const n = p.nutriments ?? {}
  const servingUnit = p.serving_quantity_unit?.toLowerCase()
  const sq = numberValue(p.serving_quantity)
  const servingG = (sq && servingUnit ? massText(`${sq} ${servingUnit}`) : null) ?? massText(p.serving_size) ?? (sq && !servingUnit ? sq : null)
  // Use only as-sold values. Prepared columns describe a different basis.
  const read = (suffix:'100g'|'serving'):ProductNutrition => {
    const get = (k:string) => numberValue(n[`${k}_${suffix}`])
    const energy = get('energy-kcal'), kj = get('energy-kj') ?? get('energy')
    const sodium = get('sodium'), salt = get('salt'), cholesterol = get('cholesterol')
    return { kcal: energy ?? (kj===null?null:round(kj/4.184)), carbs:get('carbohydrates'), sugar:get('sugars'), addedSugar:get('added-sugars'), freeSugar:null, protein:get('proteins'), fat:get('fat'), satfat:get('saturated-fat'), transfat:get('trans-fat'), fibre:get('fiber'), sodium:sodium!==null?round(sodium*1000):salt!==null?round(salt*1000/2.5):null, dietChol:cholesterol===null?null:round(cholesterol*1000) }
  }
  const per100=read('100g'), perServing=read('serving')
  // Only convert between bases if a declared serving quantity is known.
  if(servingG && servingG>0) for(const key of Object.keys(per100) as (keyof ProductNutrition)[]) {
    if(per100[key]===null && perServing[key]!==null) per100[key]=round(perServing[key]!*100/servingG)
    if(perServing[key]===null && per100[key]!==null) perServing[key]=round(per100[key]!*servingG/100)
  }
  const basis:'100g'|'serving' = nutritionCount(per100)>0 ? '100g' : 'serving'
  const selected = basis==='100g'?per100:perServing
  return {per100,perServing,servingG,basis,selected,declared:nutritionCount(selected)}
}
export function barcodeKey(code: unknown):string {return typeof code==='string' ? code.trim().replace(/^0+(?=\d)/,'') : ''}
export function isValidBarcode(code:string):boolean {
  if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(code))return false
  const digits=code.split('').map(Number), check=digits.pop()!
  return (10-digits.reverse().reduce((s,n,i)=>s+n*(i%2===0?3:1),0)%10)%10===check
}
export function productName(p:OffProduct):string {return p.product_name || p.product_name_en || p.product_name_ms || 'Packaged product'}
export function barcodeResult(p:OffProduct) {
  const n=offNutrients(p)
  return {found:true,code:p.code??null,name:productName(p)+(p.brands?' — '+p.brands:''),productName:productName(p),brand:p.brands??null,packageQuantity:p.quantity??null,packageGrams:packageAmount(p),ingredientsText:p.ingredients_text??null,nutrientsDeclared:n.declared,incompleteNutrition:n.declared<4,servingBasis:n.basis,servingG:n.servingG,per100:n.per100,perServing:n.perServing,nutrition:n.selected,provenance:'manufacturer',source:productName(p)+' (Open Food Facts; label data, verify variant)'}
}

/** Label values are explicitly supplied in g/mg/kcal; no OFF conversions. */
export function readLabelNutrition(raw:Record<string,unknown>):ProductNutrition {
  const fields=['kcal','carbs','sugar','protein','fat','satfat','fibre','sodium','transfat','dietChol','freeSugar','addedSugar'] as const
  const result=Object.fromEntries(fields.map(k=>[k,numberValue(raw[k])])) as ProductNutrition
  // Free sugar is not reliably derivable from a generic nutrition label.
  result.freeSugar=null
  return result
}

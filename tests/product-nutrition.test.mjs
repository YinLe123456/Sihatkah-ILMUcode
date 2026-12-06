import assert from 'node:assert/strict'
import {offNutrients, barcodeResult, barcodeKey, isValidBarcode, packageAmount, readLabelNutrition, numberValue} from '../supabase/functions/analyse-food/product-nutrition.ts'
let count=0
const test=(name,fn)=>{fn();count++;console.log('PASS '+name)}
const close=(a,b)=>assert.ok(Math.abs(a-b)<0.01,`${a} != ${b}`)
test('per 100g nutrition is retained even with missing serving fields',()=>{
 const p=offNutrients({nutriments:{'energy-kcal_100g':450,carbohydrates_100g:60,proteins_100g:10,fat_100g:20,sodium_100g:1.2}})
 assert.equal(p.basis,'100g');assert.equal(p.selected.kcal,450);assert.equal(p.selected.sodium,1200);assert.equal(p.perServing.kcal,null)
})
test('normalises serving-only data when declared serving weight exists',()=>{
 const p=offNutrients({serving_quantity:'30',serving_quantity_unit:'g',nutriments:{'energy-kcal_serving':'150',carbohydrates_serving:'18',sodium_serving:0.15}})
 assert.equal(p.basis,'100g');assert.equal(p.selected.kcal,500);assert.equal(p.selected.carbs,60);assert.equal(p.selected.sodium,500)
})
test('serving-only data with unknown serving weight stays per serving',()=>{
 const p=offNutrients({nutriments:{'energy-kcal_serving':200,proteins_serving:5}});assert.equal(p.basis,'serving');assert.equal(p.selected.kcal,200);assert.equal(p.servingG,null)
})
test('mixed missing fields filled only with known serving quantity',()=>{
 const p=offNutrients({serving_size:'25 g',nutriments:{'energy-kcal_100g':400,'sugars_serving':5}});assert.equal(p.per100.sugar,20);assert.equal(p.perServing.kcal,100);assert.equal(p.per100.freeSugar,null)
})
test('zero retained; empty, null, negative and malformed numbers stay unknown',()=>{
 assert.equal(numberValue('0'),0);assert.equal(numberValue(''),null);assert.equal(numberValue(null),null);assert.equal(numberValue('-1'),null);assert.equal(numberValue('3g'),null);assert.equal(numberValue('2,5'),2.5)
})
test('energy kJ, sodium from salt, cholesterol converted once',()=>{
 const p=offNutrients({nutriments:{'energy-kj_100g':418.4,salt_100g:2.5,cholesterol_100g:0.03}});close(p.selected.kcal,100);assert.equal(p.selected.sodium,1000);assert.equal(p.selected.dietChol,30)
})
test('as-sold nutrition never replaced with prepared-column data',()=>{
 const p=offNutrients({nutriments:{'energy-kcal_prepared_100g':90,'energy-kcal_100g':450}});assert.equal(p.selected.kcal,450)
 const unknown=offNutrients({nutriments:{'energy-kcal_prepared_100g':90}});assert.equal(unknown.declared,0)
})
test('packaged product identity and nutrition come from same selected product',()=>{
 const r=barcodeResult({code:'9556001128836',product_name:'Fixture curry noodles',brands:'Test',quantity:'5 x 79 g',nutriments:{'energy-kcal_100g':450}});assert.equal(r.nutrition.kcal,450);assert.equal(r.packageGrams,395);assert.equal(r.nutrientsDeclared,1);assert.equal(r.incompleteNutrition,true)
})
test('barcode check digit, UPC leading zeros, invalid input',()=>{
 assert.equal(isValidBarcode('9556001128836'),true);assert.equal(isValidBarcode('9556001128837'),false);assert.equal(isValidBarcode('abc12345'),false);assert.equal(barcodeKey('0036000291452'),barcodeKey('036000291452'))
})
test('package and serving quantities are not interchangeable',()=>{
 assert.equal(packageAmount({serving_size:'30 g'}),null);assert.equal(packageAmount({quantity:'1.5 l'}),1500);assert.equal(packageAmount({quantity:'5 x 79 g'}),395);assert.equal(packageAmount({quantity:'20 pieces'}),null)
})
test('missing label nutrition remains unknown and mg is not reconverted',()=>{
 const n=readLabelNutrition({kcal:'200',sodium:450,freeSugar:100,carbs:12});assert.equal(n.sodium,450);assert.equal(n.kcal,200);assert.equal(n.sugar,null);assert.equal(n.freeSugar,null)
})
console.log(`${count} passed, 0 failed (deterministic product fixtures, no network)`)

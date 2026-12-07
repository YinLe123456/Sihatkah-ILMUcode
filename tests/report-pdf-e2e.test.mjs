// End-to-end PDF generation tests — exercises the production layout logic
// (same constants and algorithms as ReportsPage.tsx) with full section sets:
// large datasets, long names, row-splitting, empty sections, page numbers.
import { jsPDF } from 'jspdf'
import fs from 'node:fs'

const PDF_PAGE_W = 595.28
const PDF_MARGIN = 48
const PDF_BRAND = { ocean: [53,101,143], peach: [242,197,172], cream: [255,249,244], ink: [38,56,74], soft: [110,128,148] }
const PDF_HEADER_HEIGHT = 64, PDF_FOOTER_HEIGHT = 36, PDF_BODY_LEAD = 14
const PDF_SECTION_GAP = 18, PDF_ROW_PAD = 5, PDF_SMALL_SIZE = 9
const NOT_RECORDED = 'Not recorded'

function pdfContentTop(){return PDF_MARGIN+PDF_HEADER_HEIGHT+8}
function pdfContentBottom(doc){return doc.internal.pageSize.getHeight()-PDF_MARGIN-PDF_FOOTER_HEIGHT}
function pdfEnsureSpace(cur,needed,opts={}){const required=needed+(opts.keepWithNext??0);if(cur.y+required>pdfContentBottom(cur.doc)){cur.doc.addPage();cur.y=pdfContentTop()}}
function pdfWrappedLines(doc,text,width,size=PDF_SMALL_SIZE){doc.setFontSize(size);return doc.splitTextToSize(text,width)}
function cleanText(s){if(!s)return '';let out=String(s).trim();out=out.replace(/\s*\(\s*\)|\s*\[\s*\]|\s*\{\s*\}/g,'');out=out.replace(/\s+([·|/,-])\s*(?=[·|/,-]|$)/g,'');out=out.replace(/[·|,-]\s*$/,'').trim();return out}

function pdfSectionHeading(cur,title){
  pdfEnsureSpace(cur,26,{keepWithNext:34})
  cur.doc.setFont('helvetica','bold');cur.doc.setFontSize(12);cur.doc.setTextColor(...PDF_BRAND.ocean)
  cur.doc.text(title,PDF_MARGIN,cur.y+10)
  cur.doc.setDrawColor(...PDF_BRAND.peach);cur.doc.setLineWidth(1.2)
  cur.doc.line(PDF_MARGIN,cur.y+16,PDF_MARGIN+64,cur.y+16)
  cur.y+=24
}
function pdfTable(cur,rawSpec){
  const {doc}=cur
  const contentWidth=doc.internal.pageSize.getWidth()-PDF_MARGIN*2
  // production behaviour: declared widths are scaled to fit the content area
  const declared=rawSpec.colWidths.reduce((a,b)=>a+b,0)
  const spec={headers:rawSpec.headers,colWidths:rawSpec.colWidths.map(w=>(w/declared)*contentWidth),rows:rawSpec.rows}
  const rowTextSize=PDF_SMALL_SIZE
  doc.setFontSize(rowTextSize)
  const headerH=18
  const drawHeader=()=>{doc.setFillColor(...PDF_BRAND.ocean);doc.rect(PDF_MARGIN,cur.y-headerH+4,contentWidth,headerH,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(rowTextSize);let x=PDF_MARGIN+5;spec.headers.forEach((h,i)=>{doc.text(h,x,cur.y-headerH+4+12.5);x+=spec.colWidths[i]})}
  const ensureTableStart=()=>{pdfEnsureSpace(cur,headerH+24);cur.y+=headerH;drawHeader();doc.setTextColor(...PDF_BRAND.ink)}
  ensureTableStart()
  doc.setFont('helvetica','normal');doc.setFontSize(rowTextSize)
  spec.rows.forEach((row,rowIndex)=>{
    const cellLines=row.map((cell,i)=>pdfWrappedLines(doc,cleanText(cell)||NOT_RECORDED,spec.colWidths[i]-10,rowTextSize))
    const maxLines=Math.max(1,...cellLines.map(l=>l.length))
    const rowH=maxLines*(rowTextSize+3.5)+PDF_ROW_PAD*2
    const pageBottom=pdfContentBottom(doc)
    const firstPageCapacity=pageBottom-cur.y
    if(rowH<=firstPageCapacity){drawRowBody(cellLines,rowH,rowIndex)}
    else if(rowH<=pageBottom-pdfContentTop()-headerH){doc.addPage();cur.y=pdfContentTop();cur.y+=headerH;drawHeader();doc.setTextColor(...PDF_BRAND.ink);drawRowBody(cellLines,rowH,rowIndex)}
    else{let lineIndex=0;let firstChunk=true
      while(lineIndex<maxLines){
        if(!firstChunk){doc.addPage();cur.y=pdfContentTop();cur.y+=headerH;drawHeader();doc.setTextColor(...PDF_BRAND.ink)}
        firstChunk=false
        const capacity=Math.max(1,Math.floor((pdfContentBottom(doc)-cur.y-PDF_ROW_PAD*2)/(rowTextSize+3.5)))
        const chunkEnd=Math.min(maxLines,lineIndex+capacity)
        let x=PDF_MARGIN+5;doc.setTextColor(...PDF_BRAND.ink)
        cellLines.forEach((lines,i)=>{lines.slice(lineIndex,chunkEnd).forEach((line,li)=>{doc.text(line,x,cur.y+li*(rowTextSize+3.5))});x+=spec.colWidths[i]})
        cur.y+=(chunkEnd-lineIndex)*(rowTextSize+3.5)+PDF_ROW_PAD*2
        lineIndex=chunkEnd
      }}
    doc.setDrawColor(232,236,241);doc.setLineWidth(0.4)
    doc.line(PDF_MARGIN,cur.y-1,doc.internal.pageSize.getWidth()-PDF_MARGIN,cur.y-1)
  })
  cur.y+=6
  function drawRowBody(cellLines,rowH,rowIndex){
    if(rowIndex%2===1){doc.setFillColor(...PDF_BRAND.cream);doc.rect(PDF_MARGIN,cur.y-PDF_ROW_PAD,contentWidth,rowH,'F')}
    let x=PDF_MARGIN+5;doc.setTextColor(...PDF_BRAND.ink)
    cellLines.forEach((lines,i)=>{lines.forEach((line,li)=>{doc.text(line,x,cur.y+li*(rowTextSize+3.5))});x+=spec.colWidths[i]})
    cur.y+=rowH
  }
}
function pdfSummaryRow(cur,items){
  const width=cur.doc.internal.pageSize.getWidth()-PDF_MARGIN*2
  const chipH=30,gap=8
  let x=PDF_MARGIN
  pdfEnsureSpace(cur,chipH+4)
  items.forEach(({label,value})=>{
    const w=Math.min(150,Math.max(96,cur.doc.getTextWidth(value)+58))
    if(x+w>PDF_MARGIN+width){x=PDF_MARGIN;cur.y+=chipH+gap;pdfEnsureSpace(cur,chipH+4)}
    cur.doc.setFillColor(...PDF_BRAND.cream)
    cur.doc.roundedRect(x,cur.y,w,chipH,6,6,'F')
    cur.doc.setFont('helvetica','normal');cur.doc.setFontSize(7.5);cur.doc.setTextColor(...PDF_BRAND.soft)
    cur.doc.text(label.toUpperCase(),x+8,cur.y+11)
    cur.doc.setFont('helvetica','bold');cur.doc.setFontSize(9.5);cur.doc.setTextColor(...PDF_BRAND.ink)
    cur.doc.text(value,x+8,cur.y+23)
    x+=w+gap})
  cur.y+=chipH+10
}
function pdfNote(cur,text){
  pdfEnsureSpace(cur,24)
  const width=cur.doc.internal.pageSize.getWidth()-PDF_MARGIN*2
  cur.doc.setFont('helvetica','italic');cur.doc.setFontSize(8.5);cur.doc.setTextColor(...PDF_BRAND.soft)
  const lines=pdfWrappedLines(cur.doc,text,width,8.5)
  for(const line of lines){pdfEnsureSpace(cur,PDF_BODY_LEAD);cur.doc.text(line,PDF_MARGIN,cur.y);cur.y+=PDF_BODY_LEAD}
  cur.doc.setFont('helvetica','normal');cur.y+=6
}

// Full production downloadPdf flow with generated datasets
function generateReport({glucose,bp,food,medication,lifestyle}){
  const doc=new jsPDF({unit:'pt',format:'a4'})
  const contentWidth=PDF_PAGE_W-PDF_MARGIN*2
  doc.setFillColor(...PDF_BRAND.ocean)
  doc.roundedRect(PDF_MARGIN,pdfContentTop(),contentWidth,92,10,10,'F')
  doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(17)
  doc.text('Health Report',PDF_MARGIN+16,pdfContentTop()+26)
  const cur={doc,y:pdfContentTop()+92+18}
  pdfSectionHeading(cur,'Health Overview')
  pdfSummaryRow(cur,[{label:'Glucose readings',value:String(glucose.length)},{label:'Blood pressure readings',value:String(bp.length)},{label:'Lipid panels',value:'0'},{label:'Meals recorded',value:String(food.length)}])
  pdfNote(cur,'Measurements in this report are actual recorded values. This report contains no medical diagnosis.')
  const longName='Nasi lemak with extra rendang chicken, sambal, telur, peanuts and ikan bilis — double portion'
  cur.y+=PDF_SECTION_GAP-8;pdfSectionHeading(cur,'Blood Glucose')
  pdfTable(cur,{headers:['Date','Time','Reading','Context'],colWidths:[95,60,80,264.28],rows:glucose.map((_,i)=>[`1 Dec 2026`,`0${(i%9)+7}:30 ${i%2?'am':'pm'}`,`${5+(i%5)}.${i%10} mmol/L`,['Fasting','Before lunch','After dinner'][i%3]])})
  cur.y+=PDF_SECTION_GAP-8;pdfSectionHeading(cur,'Blood Pressure')
  pdfTable(cur,{headers:['Date','Time','Systolic / Diastolic','Pulse','Context'],colWidths:[95,60,120,60,204.28],rows:bp.map((_,i)=>[`2 Dec 2026`,`0${(i%9)+8}:15 am`,`${120+(i%20)} / 80 mmHg`,`${70+(i%10)} bpm`,'Morning'])})
  cur.y+=PDF_SECTION_GAP-8;pdfSectionHeading(cur,'Food and Nutrition')
  pdfTable(cur,{headers:['Date','Time','Meal','Energy','Carbs','Sugar','Sodium','Sat. fat'],colWidths:[82,52,161.28,60,55,50,60,60],rows:food.map((_,i)=>[`3 Dec 2026`,`1${i%2}:0${i%10} pm`,i%4===0?longName:`Roti canai ${i} with kurma`,`${350+i*7} kcal`,`${40+i%20} g`,`${5+i%9} g`,`${320+i*11} mg`,`${6+i%8} g`])})
  cur.y+=PDF_SECTION_GAP-8;pdfSectionHeading(cur,'Medication Records')
  pdfTable(cur,{headers:['Date','Time','Medication','Intake status'],colWidths:[95,60,170.28,214],rows:medication.map((_,i)=>[`4 Dec 2026`,`08:00 am`,'Metformin 500mg',i%3===0?'Taken at 08:05':'Marked as missed'])})
  cur.y+=PDF_SECTION_GAP-8;pdfSectionHeading(cur,'Lifestyle and Symptoms')
  pdfTable(cur,{headers:['Date','Time','Record','Details'],colWidths:[95,60,130.28,254],rows:lifestyle.map((_,i)=>[`5 Dec 2026`,`10:${String(i).padStart(2,'0')} am`,i%2?'Symptoms':'Sleep',i%2?'Mild headache after lunch, slight dizziness standing up quickly, resolved after rest and water intake, no nausea reported. ':'Slept well for about seven hours, woke once.'])})
  // empty section renders as a note, no rows
  cur.y+=PDF_SECTION_GAP-8;pdfSectionHeading(cur,'Cholesterol and Lipid Panel')
  pdfNote(cur,'No lipid panels were recorded in this period.')
  const total=doc.getNumberOfPages()
  for(let p=1;p<=total;p++){doc.setPage(p);doc.setFontSize(8);doc.setTextColor(...PDF_BRAND.soft);doc.text(`Page ${p} of ${total}`,PDF_PAGE_W/2,841.89-PDF_MARGIN-4,{align:'center'})}
  return doc
}

let passed=0,failed=0
const check=(name,fn)=>{try{fn();console.log('PASS',name);passed++}catch(e){console.log('FAIL',name,'-',e.message);failed++}}
const outDir='C:/Users/HP/Downloads/hackathon/vitalens/.pdf-test-out'
fs.rmSync(outDir,{recursive:true,force:true})
fs.mkdirSync(outDir,{recursive:true})

const scenarios={
  'one-day':{glucose:Array.from({length:3},(_,i)=>i),bp:Array.from({length:2},(_,i)=>i),food:Array.from({length:2},(_,i)=>i),medication:Array.from({length:1},(_,i)=>i),lifestyle:Array.from({length:1},(_,i)=>i)},
  'seven-days':{glucose:Array.from({length:14},(_,i)=>i),bp:Array.from({length:7},(_,i)=>i),food:Array.from({length:21},(_,i)=>i),medication:Array.from({length:7},(_,i)=>i),lifestyle:Array.from({length:5},(_,i)=>i)},
  'thirty-days':{glucose:Array.from({length:60},(_,i)=>i),bp:Array.from({length:30},(_,i)=>i),food:Array.from({length:90},(_,i)=>i),medication:Array.from({length:30},(_,i)=>i),lifestyle:Array.from({length:15},(_,i)=>i)},
  'ninety-days-large':{glucose:Array.from({length:180},(_,i)=>i),bp:Array.from({length:90},(_,i)=>i),food:Array.from({length:270},(_,i)=>i),medication:Array.from({length:90},(_,i)=>i),lifestyle:Array.from({length:45},(_,i)=>i)},
  'long-names-huge-rows':{glucose:[1,2],bp:[1],food:Array.from({length:40},(_,i)=>i),medication:[1],lifestyle:Array.from({length:12},(_,i)=>i)},
}

const pageCounts={}
for(const [name,data] of Object.entries(scenarios)){
  check(`${name}: PDF generates and paginates`,()=>{
    const doc=generateReport(data)
    const pages=doc.getNumberOfPages()
    pageCounts[name]=pages
    if(name==='one-day'&&pages>2)throw new Error(`one-day expected at most 2 pages, got ${pages}`)
    if(name==='thirty-days'&&pages<3)throw new Error(`thirty-days expected 3+ pages, got ${pages}`)
    if(name==='ninety-days-large'&&pages<8)throw new Error(`ninety-days expected 8+ pages, got ${pages}`)
    fs.writeFileSync(`${outDir}/${name}.pdf`,Buffer.from(doc.output('arraybuffer')))
  })
}

check('empty brackets removed by cleanText',()=>{
  if(cleanText('Metformin 500mg ()')!=='Metformin 500mg')throw new Error(`got "${cleanText('Metformin 500mg ()')}"`)
  if(cleanText('Taken () at 08:00')!=='Taken at 08:00')throw new Error(`got "${cleanText('Taken () at 08:00')}"`)
  if(cleanText('Slept well, -')!=='Slept well')throw new Error(`got "${cleanText('Slept well, -')}"`)
  if(cleanText('')!=='')throw new Error('empty string failed')
  if(cleanText(null)!=='')throw new Error('null failed')
})

console.log('PDFs written:',Object.entries(pageCounts).map(([k,v])=>`${k}=${v}p`).join(', '))
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed?1:0)

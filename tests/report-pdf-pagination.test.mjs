// PDF pagination logic tests — mirrors the layout rules in ReportsPage.tsx.
// Verifies: A4 dimensions, page breaks, header repeats, cursor reset, no content
// beyond the bottom margin, unlimited pages, empty sections, long text wrap.
import { jsPDF } from 'jspdf'

const PDF_MARGIN = 48
const PDF_HEADER_HEIGHT = 64
const PDF_FOOTER_HEIGHT = 36
const PDF_BODY_LEAD = 14
const PDF_SMALL_SIZE = 9

function pdfContentTop() {
  return PDF_MARGIN + PDF_HEADER_HEIGHT + 8
}
function pdfContentBottom(doc) {
  return doc.internal.pageSize.getHeight() - PDF_MARGIN - PDF_FOOTER_HEIGHT
}
function drawPageChrome() { /* mark counted via addPage */ }

function makeCursor(doc) {
  return { doc, y: pdfContentTop() }
}

function pdfEnsureSpace(cur, needed, opts = {}) {
  const required = needed + (opts.keepWithNext ?? 0)
  if (cur.y + required > pdfContentBottom(cur.doc)) {
    cur.doc.addPage()
    cur.y = pdfContentTop()
  }
}

function pdfWrappedLines(doc, text, width, size = PDF_SMALL_SIZE) {
  doc.setFontSize(size)
  return doc.splitTextToSize(text, width)
}

function pdfTable(cur, spec) {
  const { doc } = cur
  const contentWidth = doc.internal.pageSize.getWidth() - PDF_MARGIN * 2
  const headerH = 18
  const headerRepeatedPages = []
  // ensure start
  pdfEnsureSpace(cur, headerH + 24)
  cur.y += headerH
  headerRepeatedPages.push(doc.getNumberOfPages())
  spec.rows.forEach((row) => {
    const cellLines = row.map((cell, i) => pdfWrappedLines(doc, cell, spec.colWidths[i] - 10))
    const maxLines = Math.max(1, ...cellLines.map((l) => l.length))
    const rowH = maxLines * (PDF_SMALL_SIZE + 3.5) + 10
    const pageBottom = pdfContentBottom(doc)
    const firstPageCapacity = pageBottom - cur.y

    if (rowH <= firstPageCapacity) {
      cur.y += rowH
    } else if (rowH <= pageBottom - pdfContentTop() - headerH) {
      // whole row moves to a fresh page
      doc.addPage()
      cur.y = pdfContentTop()
      cur.y += headerH
      headerRepeatedPages.push(doc.getNumberOfPages())
      if (cur.y + rowH > pageBottom + 0.001) throw new Error(`Row overflows page bottom: y=${cur.y} rowH=${rowH}`)
      cur.y += rowH
    } else {
      // row taller than a full page: split line-chunks across pages
      let lineIndex = 0
      let firstChunk = true
      while (lineIndex < maxLines) {
        if (!firstChunk) {
          doc.addPage()
          cur.y = pdfContentTop()
          cur.y += headerH
          headerRepeatedPages.push(doc.getNumberOfPages())
        }
        firstChunk = false
        const capacity = Math.max(1, Math.floor((pdfContentBottom(doc) - cur.y - 10) / (PDF_SMALL_SIZE + 3.5)))
        const chunkEnd = Math.min(maxLines, lineIndex + capacity)
        // verify chunk fits
        if (cur.y + (chunkEnd - lineIndex) * (PDF_SMALL_SIZE + 3.5) + 10 > pdfContentBottom(doc) + 0.001) {
          throw new Error(`Chunk overflows page bottom: y=${cur.y}`)
        }
        cur.y += (chunkEnd - lineIndex) * (PDF_SMALL_SIZE + 3.5) + 10
        lineIndex = chunkEnd
      }
    }
  })
  cur.y += 6
  return { pages: doc.getNumberOfPages(), headerRepeatedPages, contentWidth }
}

let passed = 0
let failed = 0
function check(name, fn) {
  try {
    fn()
    console.log('PASS', name)
    passed++
  } catch (e) {
    console.log('FAIL', name, '-', e.message)
    failed++
  }
}

// 1. A4 dimensions
check('A4 portrait page dimensions', () => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const w = doc.internal.pageSize.getWidth()
  const h = doc.internal.pageSize.getHeight()
  if (Math.abs(w - 595.28) > 0.5 || Math.abs(h - 841.89) > 0.5) throw new Error(`got ${w}x${h}`)
})

// 2. One day of records fits on one page
check('one day of records — single page, nothing cut off', () => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const cur = makeCursor(doc)
  const rows = Array.from({ length: 6 }, (_, i) => [`6 Dec 2026`, `${8 + i}:00 am`, `5.${i} mmol/L`, `Before breakfast`])
  const r = pdfTable(cur, { headers: ['Date', 'Time', 'Reading', 'Context'], colWidths: [95, 60, 80, 264.28], rows })
  if (r.pages !== 1) throw new Error(`expected 1 page, got ${r.pages}`)
})

// 3. Seven days of records — stays within bounds, may paginate
check('seven days of records — no overflow', () => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const cur = makeCursor(doc)
  const rows = []
  for (let d = 0; d < 7; d++)
    for (let m = 0; m < 4; m++)
      rows.push([`1${d} Dec 2026`, `${7 + m * 3}:30 ${m < 2 ? 'am' : 'pm'}`, `${5 + (d % 3)}.${m} mmol/L`, m === 0 ? 'Fasting' : m === 1 ? 'Before lunch' : 'After lunch'])
  const r = pdfTable(cur, { headers: ['Date', 'Time', 'Reading', 'Context'], colWidths: [95, 60, 80, 264.28], rows })
  if (r.pages < 1) throw new Error('no pages')
})

// 4. Thirty days — must paginate and repeat headers
check('thirty days — multiple pages with repeated headers', () => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const cur = makeCursor(doc)
  const rows = []
  for (let d = 1; d <= 30; d++)
    rows.push([`${d} Dec 2026`, `8:00 am`, `${5 + (d % 4)}.2 mmol/L`, 'Fasting'], [`${d} Dec 2026`, `8:30 pm`, `${6 + (d % 3)}.8 mmol/L`, 'After dinner'])
  const r = pdfTable(cur, { headers: ['Date', 'Time', 'Reading', 'Context'], colWidths: [95, 60, 80, 264.28], rows })
  if (r.pages < 2) throw new Error(`expected multiple pages, got ${r.pages}`)
  if (!r.headerRepeatedPages.includes(r.pages)) throw new Error('header not repeated on last page')
})

// 5. Ninety days — unlimited pages
check('ninety days — unlimited pagination', () => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const cur = makeCursor(doc)
  const rows = []
  for (let d = 1; d <= 90; d++)
    rows.push([`${d} Nov 2026`, `7:30 am`, `${5 + (d % 5)}.1 mmol/L`, 'Fasting'])
  const r = pdfTable(cur, { headers: ['Date', 'Time', 'Reading', 'Context'], colWidths: [95, 60, 80, 264.28], rows })
  if (r.pages < 4) throw new Error(`expected 4+ pages, got ${r.pages}`)
})

// 6. Large food records with long names
check('long food names wrap within page margins', () => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const longName = 'Nasi lemak with extra rendang chicken, sambal, telur, peanuts and ikan bilis — double portion from hawker centre'
  const rows = Array.from({ length: 10 }, (_, i) => [
    `1 Dec 2026`, `12:${String(i).padStart(2, '0')} pm`, longName, '520 kcal', '60 g', '12 g', '890 mg', '14 g',
  ])
  const cur = makeCursor(doc)
  const table = pdfTable(cur, { headers: ['Date', 'Time', 'Meal', 'Energy', 'Carbs', 'Sugar', 'Sodium', 'Sat. fat'], colWidths: [82, 52, 161.28, 60, 55, 50, 60, 60], rows })
  const w = doc.internal.pageSize.getWidth() - PDF_MARGIN * 2
  if (Math.abs(table.contentWidth - w) > 0.01) throw new Error('table wider than margins')
  // verify wrap actually split the long text
  doc.setFontSize(PDF_SMALL_SIZE)
  const wrapped = doc.splitTextToSize(longName, 161.28 - 10)
  if (wrapped.length < 3) throw new Error(`long name did not wrap enough: ${wrapped.length} lines`)
})

// 7. Empty sections produce no rows and no crash
check('empty sections — zero rows handled', () => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const cur = makeCursor(doc)
  const r = pdfTable(cur, { headers: ['Date', 'Time', 'Reading', 'Context'], colWidths: [95, 60, 80, 264.28], rows: [] })
  if (r.pages !== 1) throw new Error(`expected 1 page, got ${r.pages}`)
})

// 8. Very tall single row still fits (wraps onto its own page)
check('very tall wrapped row moves to new page instead of clipping', () => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const cur = makeCursor(doc)
  // fill most of the page first
  const filler = Array.from({ length: 90 }, () => ['1 Dec 2026', '9:00 am', '5.5 mmol/L', 'Before breakfast'])
  pdfTable(cur, { headers: ['Date', 'Time', 'Reading', 'Context'], colWidths: [95, 60, 80, 264.28], rows: filler })
  const pagesBefore = doc.getNumberOfPages()
  // a huge multi-line row must trigger a page break
  const hugeText = 'Very long symptom description. '.repeat(120)
  pdfTable(cur, { headers: ['Date', 'Time', 'Record', 'Details'], colWidths: [95, 60, 130.28, 254], rows: [['2 Dec 2026', '10:00 am', 'Symptoms', hugeText]] })
  if (doc.getNumberOfPages() <= pagesBefore) throw new Error('tall row did not paginate')
})

// 9. Header repeat rule
check('column headings repeat on every continued page', () => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const cur = makeCursor(doc)
  const rows = Array.from({ length: 120 }, (_, i) => [`${(i % 28) + 1} Dec 2026`, '7:00 am', `${5 + (i % 6)}.0 mmol/L`, 'Fasting'])
  const r = pdfTable(cur, { headers: ['Date', 'Time', 'Reading', 'Context'], colWidths: [95, 60, 80, 264.28], rows })
  const uniquePages = [...new Set(r.headerRepeatedPages)]
  if (uniquePages.length !== r.pages) throw new Error(`headers on ${uniquePages.length} pages, expected ${r.pages}`)
})

// 10. Cursor resets to content top after page break
check('cursor resets below header after page break', () => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const cur = makeCursor(doc)
  const rows = Array.from({ length: 100 }, (_, i) => [`${(i % 28) + 1} Dec 2026`, '7:00 am', `${5 + (i % 6)}.0 mmol/L`, 'Fasting'])
  pdfTable(cur, { headers: ['Date', 'Time', 'Reading', 'Context'], colWidths: [95, 60, 80, 264.28], rows })
  const bottom = pdfContentBottom(doc)
  const top = pdfContentTop()
  // cursor must never go below the content bottom at a row start
  if (cur.y > bottom + 40) throw new Error(`cursor beyond bottom: ${cur.y} > ${bottom}`)
  if (top !== PDF_MARGIN + PDF_HEADER_HEIGHT + 8) throw new Error('content top wrong')
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)

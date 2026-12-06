import { supabase, isDemoMode as isDemo } from '../lib/supabase'
import { compressImage } from './deviceAnalysis'

const DOCUMENT_ACCEPT = '.pdf,.docx,.doc'
const IMAGE_ACCEPT = 'image/*'
/** Combined accept list for the report upload inputs. */
export const REPORT_ACCEPT = IMAGE_ACCEPT + ',' + DOCUMENT_ACCEPT

export function isDocumentFile(file: File): boolean {
  const name = file.name.toLowerCase()
  return name.endsWith('.pdf') || name.endsWith('.docx') || name.endsWith('.doc')
    || file.type === 'application/pdf'
    || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    || file.type === 'application/msword'
}

/** Extract plain text from a PDF using pdfjs-dist (text layer, no OCR). */
async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  // Bundled worker keeps the build self-contained.
  const workerUrl = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const buffer = await file.arrayBuffer()
  const doc = await pdfjs.getDocument({ data: buffer }).promise
  const pages: string[] = []
  const maxPages = Math.min(doc.numPages, 10)
  for (let i = 1; i <= maxPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '))
  }
  return pages.join('\n\n')
}

/** Extract plain text from a DOCX (mammoth) — legacy .doc falls back to a
 *  raw-text scrape which works for simple Word 97 HTML-wrapped files. */
async function extractDocxText(file: File): Promise<string> {
  const mammoth = await import('mammoth/mammoth.browser')
  const buffer = await file.arrayBuffer()
  const result = await mammoth.extractRawText({ arrayBuffer: buffer })
  return result.value
}

async function extractDocText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  // Legacy .doc: decode bytes as latin1 and strip binary noise; keeps readable
  // ASCII runs (works for text-only .doc files).
  const bytes = new Uint8Array(buffer)
  let raw = ''
  for (let i = 0; i < bytes.length; i++) raw += String.fromCharCode(bytes[i])
  const runs = raw.match(/[\x20-\x7E\n\r\t]{8,}/g) ?? []
  return runs.join('\n').replace(/\s{3,}/g, '\n').slice(0, 60_000)
}

/** Turn a functions.invoke error into a specific, actionable message. */
function analyseLipidError(error: unknown): Error {
  const e = error as { status?: number; context?: { status?: number; error?: string }; message?: string }
  const status = e.status ?? e.context?.status
  const detail = e.context?.error ?? ''
  if (status === 404 || /Requested function was not found|not deployed/i.test(detail + ' ' + (e.message ?? ''))) {
    return new Error(
      'The report analysis service is not deployed on this Supabase project yet. Run: supabase functions deploy analyse-lipid-report — or enter the values manually.',
    )
  }
  if (status === 401 || status === 403) {
    return new Error('Your session has expired. Please sign in again and retry, or enter the values manually.')
  }
  if (status === 429 || /busy/i.test(detail)) {
    return new Error('The AI service is busy. Please retry in a minute, or enter the values manually.')
  }
  return new Error(
    (detail ? 'Report analysis failed: ' + detail : 'Report analysis is unavailable.') +
    ' Please enter the values manually.',
  )
}

/** Extract text from an uploaded document (PDF/DOCX/DOC). */
export async function extractDocumentText(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return extractPdfText(file)
  if (name.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return extractDocxText(file)
  return extractDocText(file)
}

/** Analyse a blood test report from extracted document text via the
 *  analyse-lipid-report Edge Function (reportText mode). Values the AI cannot
 *  read confidently are null — never guessed. Concentrations in mmol/L. */
export async function analyseLipidReportText(reportText: string): Promise<ExtractedLipidPanel> {
  if (isDemo()) {
    throw new Error(
      'Blood report analysis is not available in demo mode. Please enter the lipid values manually.',
    )
  }
  if (!reportText.trim() || reportText.trim().length < 20) {
    throw new Error(
      'No readable text was found in this document. If it is a scanned image saved as PDF, please photograph or upload the report as an image instead.',
    )
  }
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) throw new Error('Please sign in again to analyse a blood report.')
  const { data, error } = await supabase.functions.invoke('analyse-lipid-report', {
    body: { reportText, consent: true },
    headers: { Authorization: `Bearer ${token}` },
  })
  if (error) {
    throw analyseLipidError(error)
  }
  const result = data as Partial<ExtractedLipidPanel> | null
  if (!result || typeof result !== 'object') {
    throw new Error('The analysis returned no readable data. Please enter the values manually.')
  }
  return {
    totalCholesterol: result.totalCholesterol ?? null,
    ldl: result.ldl ?? null,
    hdl: result.hdl ?? null,
    triglycerides: result.triglycerides ?? null,
    unitDetected: result.unitDetected === 'mg/dL' || result.unitDetected === 'mmol/L' ? result.unitDetected : 'unknown',
    labRanges: result.labRanges ?? null,
    testDate: result.testDate ?? null,
    fasting: result.fasting === 'fasting' || result.fasting === 'non-fasting' ? result.fasting : 'unknown',
    readable: Boolean(result.readable),
    notes: Array.isArray(result.notes) ? result.notes.map(String) : [],
    model: typeof result.model === 'string' ? result.model : 'unknown',
  }
}

/** Structured lipid panel extracted from a lab report photo. Values the AI
 *  could not read confidently are null — they are never guessed. All
 *  concentrations are returned in mmol/L. */
export interface ExtractedLipidPanel {
  totalCholesterol: number | null
  ldl: number | null
  hdl: number | null
  triglycerides: number | null
  /** Lab's printed reference ranges, captured verbatim (e.g. "TC < 5.2 mmol/L"). */
  labRanges: string | null
  /** Test date printed on the report (YYYY-MM-DD) if legible. */
  testDate: string | null
  /** Fasting status printed on the report, if stated. */
  fasting: 'fasting' | 'non-fasting' | 'unknown'
  /** Unit the report used after Edge-Function normalisation:
   *  'mmol/L' | 'mg/dL' | 'unknown'. Values are already in this unit —
   *  the frontend must NOT convert again. */
  unitDetected: 'mmol/L' | 'mg/dL' | 'unknown'
  /** True when at least one value was read; false means "enter manually". */
  readable: boolean
  /** Non-fatal notes (e.g. "LDL not printed on this report"). */
  notes: string[]
  model: string
}

/**
 * Compress a lab report photo for OCR. Reports are text-heavy, so a larger
 * long edge than device scans keeps small printed digits legible.
 */
export async function compressReportImage(dataUrl: string, maxEdge = 1600): Promise<string> {
  return compressImage(dataUrl, maxEdge, 0.8)
}

/**
 * Extract a lipid panel from a blood test report photo via the authenticated
 * analyse-lipid-report Edge Function. Never guesses: unreadable values come
 * back null. The caller must show the result in the confirmation form before
 * anything is saved.
 */
export async function analyseLipidReport(imageDataUrl: string): Promise<ExtractedLipidPanel> {
  if (isDemo()) {
    throw new Error(
      'Blood report analysis is not available in demo mode. Please enter the lipid values manually.',
    )
  }
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) throw new Error('Please sign in again to analyse a blood report.')

  const { data, error } = await supabase.functions.invoke('analyse-lipid-report', {
    body: { image: imageDataUrl, consent: true },
    headers: { Authorization: `Bearer ${token}` },
  })
  if (error) {
    throw analyseLipidError(error)
  }
  const result = data as Partial<ExtractedLipidPanel> | null
  if (!result || typeof result !== 'object') {
    throw new Error('The analysis returned no readable data. Please enter the values manually.')
  }
  return {
    totalCholesterol: result.totalCholesterol ?? null,
    ldl: result.ldl ?? null,
    hdl: result.hdl ?? null,
    triglycerides: result.triglycerides ?? null,
    unitDetected: result.unitDetected === 'mg/dL' || result.unitDetected === 'mmol/L' ? result.unitDetected : 'unknown',
    labRanges: result.labRanges ?? null,
    testDate: result.testDate ?? null,
    fasting: result.fasting === 'fasting' || result.fasting === 'non-fasting' ? result.fasting : 'unknown',
    readable: Boolean(result.readable),
    notes: Array.isArray(result.notes) ? result.notes.map(String) : [],
    model: typeof result.model === 'string' ? result.model : 'unknown',
  }
}

// Supabase Edge Function: analyse-lipid-report
//
// Extracts a lipid panel (total cholesterol, LDL, HDL, triglycerides) from a
// photograph of a laboratory blood test report using ILMU Vision OCR.
//
// Hard rules encoded in the prompt AND in post-validation:
//  - Values that are unreadable, ambiguous or absent are returned as null —
//    never guessed or estimated.
//  - The lab's printed reference ranges are captured verbatim as text.
//  - No diagnosis, no cardiovascular-risk scoring, no medication advice.
//
// Auth: Supabase user JWT. Consent: explicit `consent: true` body flag.
// Secrets: ILMU_API_KEY, ILMU_API_KEY2.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const ILMU_API_URL = 'https://api.ilmu.ai/v1/chat/completions'
const ILMU_VISION_MODEL = 'ilmu-vision-v1.3'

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

const SYSTEM_PROMPT = `You are a careful medical laboratory report reader for a health tracking app.
You receive a photograph of a blood test report and extract the lipid panel.

Rules:
- Extract ONLY values that are clearly printed and legible: total cholesterol, LDL cholesterol, HDL cholesterol, triglycerides, and non-HDL cholesterol if printed.
- If a value is unreadable, ambiguous, or absent, return null for it. NEVER guess, estimate or infer a value.
- Detect the unit from section headings (e.g. "LIPID PROFILE (mmol/L)") or the units printed beside values. mmol/L and mg/dL are both common — do not assume one.
- Set "unit" to the unit the report actually uses: "mmol/L" or "mg/dL". Set it to "unknown" ONLY if no unit appears anywhere on the report.
- If the report's units are mg/dL, still return each numeric value exactly as printed together with the unit you detected.
- Capture the laboratory's own printed reference ranges verbatim as a short string (e.g. "TC < 5.2 mmol/L, LDL < 3.4 mmol/L"). If no ranges are printed, return null.
- Capture the test date printed on the report as YYYY-MM-DD if legible, else null.
- Capture the fasting status only if the report states it; otherwise "unknown".
- Do NOT interpret, diagnose, score cardiovascular risk, or give advice.
- Reply ONLY with JSON:
{"totalCholesterol":number|null,"ldl":number|null,"hdl":number|null,"triglycerides":number|null,"unit":"mmol/L"|"mg/dL"|"unknown","nonHdl":number|null,"labRanges":string|null,"testDate":string|null,"fasting":"fasting"|"non-fasting"|"unknown","notes":string[],"readable":boolean}
- "readable" is true only if at least one lipid value was clearly extracted.
- "notes" may list short factual observations like "LDL not printed on this report".`

function toMmol(value: number, unit: string, isTriglycerides: boolean): number | null {
  if (!Number.isFinite(value) || value <= 0) return null
  const factor = isTriglycerides ? 0.01129 : 0.02586
  return unit === 'mg/dL' ? Math.round(value * factor * 100) / 100 : Math.round(value * 100) / 100
}

/** Validate + normalise the model's JSON. The model may return values as
 *  strings with units ("5.2 mmol/L", "<4.0") — strip everything except
 *  digits, dot and sign so a legible value is never silently dropped as NaN. */
function toNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const m = /-?\d+(?:\.\d+)?/.exec(v.replace(/\s+/g, ''))
    return m ? Number(m[0]) : null
  }
  return null
}

function buildResult(parsed: Record<string, unknown>) {
  // Convert ONLY when the report explicitly states mg/dL. Values already in
  // mmol/L pass through unchanged. An unknown unit also passes through
  // unchanged and is flagged — the frontend asks the user to confirm the
  // unit before saving instead of guessing and double-converting.
  const unit = parsed.unit === 'mg/dL' ? 'mg/dL'
    : parsed.unit === 'mmol/L' ? 'mmol/L'
    : parsed.unit === 'unknown' ? 'unknown'
    : 'mmol/L'
  const convert = unit === 'mg/dL'
  const isTg = (field: string) => field === 'triglycerides'
  const rawValues = [
    toNum(parsed.totalCholesterol), toNum(parsed.ldl),
    toNum(parsed.hdl), toNum(parsed.triglycerides),
  ]
  const mmol = (v: number | null, isTrig: boolean) =>
    convert && v != null ? toMmol(v, 'mg/dL', isTrig) : v
  return {
    unitDetected: unit,
    totalCholesterol: mmol(toNum(parsed.totalCholesterol), false),
    ldl: mmol(toNum(parsed.ldl), false),
    hdl: mmol(toNum(parsed.hdl), false),
    triglycerides: mmol(toNum(parsed.triglycerides), isTg('triglycerides')),
    labRanges: typeof parsed.labRanges === 'string' && parsed.labRanges.trim() ? parsed.labRanges.trim().slice(0, 300) : null,
    testDate: typeof parsed.testDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.testDate)) ? String(parsed.testDate) : null,
    fasting: parsed.fasting === 'fasting' || parsed.fasting === 'non-fasting' ? parsed.fasting : 'unknown',
    readable: rawValues.some((v) => v !== null && Number.isFinite(v) && v > 0),
    notes: Array.isArray(parsed.notes)
      ? [...parsed.notes.map(String).slice(0, 5),
         ...(unit === 'unknown' ? ['Measurement unit not stated on the report — please confirm mmol/L or mg/dL before saving'] : [])]
      : (unit === 'unknown' ? ['Measurement unit not stated on the report — please confirm mmol/L or mg/dL before saving'] : []),
    model: ILMU_VISION_MODEL,
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Missing authorization header' }, 401)
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Invalid or expired session' }, 401)

  let body: { image?: unknown; reportText?: unknown; consent?: unknown }
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }
  if (body.consent !== true) return json({ error: 'User consent required for report processing' }, 403)

  const keys = [Deno.env.get('ILMU_API_KEY'), Deno.env.get('ILMU_API_KEY2')].filter(Boolean)
  if (keys.length === 0) return json({ error: 'AI service is not configured.' }, 503)

  // --- Document mode: PDF/DOCX reports are text-extracted CLIENT-SIDE and
  // sent as reportText. Parsed with the same validation as the vision path —
  // no simulated results. ---
  if (typeof body.reportText === 'string' && body.reportText.trim()) {
    const reportText = body.reportText.slice(0, 60_000)
    const textPrompt = SYSTEM_PROMPT.replace('photograph of a blood test report', 'text extraction of a blood test report')
    for (const key of keys) {
      try {
        const res = await fetch(ILMU_API_URL, {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: ILMU_VISION_MODEL,
            messages: [
              { role: 'system', content: textPrompt },
              { role: 'user', content: 'Extract the lipid panel from this blood test report text:\n\n' + reportText },
            ],
            max_tokens: 600,
            temperature: 0,
          }),
        })
        if (!res.ok) {
          const t = await res.text().catch(() => '')
          console.error('ILMU error:', res.status, t.slice(0, 200))
          if (res.status === 429) return json({ error: 'AI service is busy. Please try again shortly.' }, 429)
          continue
        }
        const data = await res.json()
        const content: string = data.choices?.[0]?.message?.content ?? ''
        const cleaned = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')
        const parsed = JSON.parse(cleaned)
        return json(buildResult(parsed))
      } catch (err) {
        console.error('analyse-lipid-report text attempt failed:', err instanceof Error ? err.message : err)
      }
    }
    return json({ error: 'Report analysis failed. Please enter the values manually.' }, 502)
  }

  const image = typeof body.image === 'string' ? body.image : ''
  if (!image.startsWith('data:image/')) return json({ error: 'Invalid image payload. Upload a JPG/PNG/WebP image, or a PDF/DOCX/DOC report.' }, 400)
  if (image.length > 20_000_000) return json({ error: 'Image too large' }, 413)

  for (const key of keys) {
    try {
      const res = await fetch(ILMU_API_URL, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ILMU_VISION_MODEL,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: 'Extract the lipid panel from this blood test report photograph.' },
                { type: 'image_url', image_url: { url: image, detail: 'high' } },
              ],
            },
          ],
          max_tokens: 600,
          temperature: 0,
        }),
      })
      if (!res.ok) {
        const t = await res.text().catch(() => '')
        console.error('ILMU error:', res.status, t.slice(0, 200))
        if (res.status === 429) return json({ error: 'AI service is busy. Please try again shortly.' }, 429)
        continue
      }
      const data = await res.json()
      const content: string = data.choices?.[0]?.message?.content ?? ''
      const cleaned = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')
      const parsed = JSON.parse(cleaned)

      return json(buildResult(parsed))
    } catch (err) {
      console.error('analyse-lipid-report attempt failed:', err instanceof Error ? err.message : err)
    }
  }
  return json({ error: 'Report analysis failed. Please enter the values manually.' }, 502)
})

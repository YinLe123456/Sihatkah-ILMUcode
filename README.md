<div align="center">
  <img src="docs/screenshots/logo.png" width="104" alt="Sihatkah logo" />
  <h1>Sihatkah</h1>
  <p><strong>Know better. Live healthier.</strong></p>
  <p>AI-powered personalised nutrition &amp; health monitoring companion</p>
  <p>ILMUcode: Jom Bina 2026 · Built by Tan Yin Le</p>
  <p><img alt="ILMU AI" src="https://img.shields.io/badge/Powered%20by-ILMU%20AI-35658F" /> <img alt="React" src="https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-35658F" /> <img alt="Supabase" src="https://img.shields.io/badge/Backend-Supabase-3ECF8E" /></p>
  <p><a href="https://sihatkah.vercel.app"><strong>Live application</strong></a> · <a href="https://yinle123456.github.io/Sihatkah-ILMUcode/">GitHub Pages</a></p>
</div>

**Target user:** Malaysian adults managing diabetes, hypertension or high cholesterol who want a simpler way to understand everyday food choices and record health measurements.

| Submission material | Link / details |
|---|---|
| Live application | [Open Sihatkah](https://sihatkah.vercel.app) |
| Demo video (maximum 2 minutes) | [ADD DEMO VIDEO LINK] |
| Real user proof | [ADD CONSENTED USER VIDEO LINK] |
| Demo account (optional) | Share credentials privately with judges; alternatively register a new account. |

> **Try it:** Open the live application, register, complete your health profile, then tap **Record → Scan Meal**. Review the analysis, confirm your portion, save the meal and open your diary. If the demo account is provided, you can explore its fictional history without entering several days of data first.

## 1. Project overview

A plate of rice can look harmless when a food tracker says it contains almost no sugar. Yet its starch is broken down into glucose during digestion. A bowl of noodles may look like a single meal, but the broth, seasoning and cooking oil can change its nutritional profile considerably. A blood pressure monitor gives a number, but the number is often left on the device instead of becoming part of a useful history.

Sihatkah began with a personal problem: my father's experience with diabetes. I wanted to make the ordinary tasks of understanding meals, recording health measurements and following daily routines less fragmented and more approachable.

### The problem

1. **Food information is difficult to interpret.** Calories and total sugar alone do not explain why a carbohydrate-rich meal may matter to someone managing diabetes. People managing hypertension or high cholesterol may need to pay attention to different nutrients.
2. **Manual recording creates friction.** Typing food ingredients, device readings and laboratory measurements repeatedly takes effort. Records that are not captured cannot help users understand patterns over time.
3. **Health information is scattered.** Food diaries, glucose readings, blood pressure results, cholesterol reports and medication schedules may live in separate places.
4. **Local and mixed meals are challenging.** Malaysian dishes often include hidden cooking oil, sauces, seasonings and drinks. Packaged food databases may also lack complete data for local products.

### Our solution

Sihatkah connects food recognition, personalised nutrition awareness and health recording into one mobile-first experience. Instead of giving users a calorie count in isolation, it aims to help them understand what a meal contributes to their day, record the measurements they actually take, and review those records over time.

**The core idea: capture with AI, calculate with code, confirm with the user, and learn from recorded history.**

## 2. How it actually works

The following screens show real development captures of Sihatkah. They illustrate the interface and workflows, not independent evidence of nutritional or clinical accuracy. The live interface may differ after subsequent updates.

### Stage 1 — Start with the person, not a generic calorie target

<p align="center"><img src="docs/screenshots/welcome.png" width="215" alt="Sihatkah welcome screen" /></p>

Users create an account and complete a health profile covering personal details, body measurements, lifestyle, selected conditions and tracking preferences. The application generates applicable nutritional references and allows preferences to be reviewed or adjusted.

This is what makes the rest of the experience personal: diabetes, hypertension and high cholesterol are not treated as identical nutrition problems. General references are not prescriptions; individual clinician-provided targets take precedence where applicable.

### Stage 2 — Capture everyday health with fewer steps

<p align="center"><img src="docs/screenshots/actions.png" width="420" alt="Dashboard quick actions for recording health and scanning a meal" /></p>

The dashboard brings the two primary actions together: recording health and scanning meals. The central Record action gives users a direct path to capture information without navigating through multiple pages.

### Stage 3 — The AI Food Scanner: the core feature

<p align="center"><img src="docs/screenshots/scan.png" width="310" alt="Food scan photo capture and gallery upload controls" /></p>

1. Take a photo or upload one from the gallery.
2. ILMU Vision identifies the meal and its components, with estimated portions and preparation information.
3. The nutrition pipeline selects suitable regional or USDA food references, checks matches and calculates available nutrient values.
4. Users can review ingredients, adjust quantities and answer relevant clarification questions when available.
5. The app recalculates nutrition and applicable intake messages before the user confirms and saves.

The design is deliberately hybrid. AI interprets the image and assists with reference suitability; code calculates the nutrient contributions. A photograph is not a weighing scale or a laboratory test, so the result remains an estimate.

**Why this matters locally:** a dish such as nasi goreng should not simply become plain white rice. Preparation, sauce and oil matter. Mixed-meal recognition must also include side dishes and beverages. Improving these cases is a continuing focus of the scanner.

### Stage 4 — Make the nutritional numbers useful

A food scan is connected to the user's daily intake rather than treated as an isolated calorie result. Portion changes affect the calculated nutrients and projected totals.

| Health profile | Nutritional awareness prioritised |
|---|---|
| Diabetes | Carbohydrates, sugar, fibre and the difference between dietary sugar and blood glucose impact |
| Hypertension | Sodium intake and relevant daily references |
| High cholesterol | Saturated fat, dietary fibre and recorded lipid results |
| General wellness | Energy, macronutrients and everyday nutritional balance |

Total sugar and free sugar are different measures. A free sugar reference must not be compared against total sugar. Missing nutrient values remain unknown rather than being silently converted to zero. Warnings are awareness messages, not clinical emergency classifications.

### Stage 5 — Packaged food is more than a barcode

A barcode identifies a product, but does not guarantee that its nutrition data exists. Sihatkah integrates Open Food Facts for packaged products. The scanner patch extends the workflow with product-name search, serving-basis validation, nutrition-label extraction and manual or clearly labelled generic-reference fallbacks.

The aim is to help users record products such as MAGGI, Lay's and local snacks even when a database entry is incomplete. Exact product nutrition must not be invented or borrowed silently from another flavour. The enhanced fallback implementation requires live deployment and product testing; coverage of every Malaysian barcode is not claimed.

### Stage 6 — Scan the medical device, not the patient's health status

<p align="center"><img src="docs/screenshots/device-scan.png" width="270" alt="Medical device photo scanning interface" /></p>

ILMU Vision reads visible values from supported medical-device displays, such as blood glucose meters and blood pressure monitors. Users review the extracted readings, units and measurement context, then confirm them before saving. Manual entry remains available when a device is unreadable or AI is unavailable.

The application does not measure blood glucose or blood pressure through the phone camera itself. It reads an existing medical device's display.

### Stage 7 — Turn a laboratory report into a usable record

<p align="center"><img src="docs/screenshots/lipid.png" width="350" alt="Editable lipid panel showing correctly populated total cholesterol and LDL fields in mmol/L" /></p>

The lipid-report scanner extracts cholesterol measurements from report images or readable document text. It supports review of total cholesterol, LDL, HDL and triglycerides, with non-HDL derived from total cholesterol minus HDL where possible. Date, fasting status and reference ranges provide additional context.

Digital PDF and DOCX text extraction are implemented; legacy DOC extraction is limited. A scanned PDF without readable text may require uploading a report image instead. Results must be confirmed before saving. Cholesterol is a periodic blood-test record, not a value predicted from food intake.

### Stage 8 — The records become a history

<p align="center"><img src="docs/screenshots/trend.png" width="460" alt="Blood glucose trend chart from recorded measurements" /></p>

The dashboard, Food Diary, Health Diary and Insights pages bring confirmed records back into view. Users can review nutritional progress, historical glucose and blood pressure readings, weight and lipid measurements. Missing dates must remain missing observations, never invented measurements.

The AI summary feature is especially important: statistics are computed from the user's actual records first. ILMU then explains those findings in plain language. It is not asked to invent measurements, identify diseases or claim that a particular meal caused a health change.

### Stage 9 — Supporting everyday routines

Medication schedules, completion tracking, daily activities, notifications and downloadable PDF health reports support the main recording workflow. These are supporting features rather than the primary AI contribution. Together they help keep everyday health information in one place.

## 3. How ILMUcode and ILMU AI are used

ILMUcode was used during the hackathon development process to build and iteratively improve Sihatkah, including its interfaces, database integration and AI workflows. The application itself calls the ILMU API through authenticated Supabase Edge Functions; it is not simply a static frontend built with an AI coding tool.

| AI capability | Implementation | Why it matters |
|---|---|---|
| Food-image understanding | `analyse-food` → ILMU Vision (`ilmu-vision-v1.3`) | Turns an everyday photo into structured meal components and estimated quantities. |
| Food-reference suitability | `analyse-food` → ILMU text-based verification | Helps reject inappropriate matches, such as crackers for a prepared flatbread. |
| Medical device recognition | `analyse-device` → ILMU Vision | Extracts visible readings for user confirmation, reducing manual typing. |
| Lipid-report extraction | `analyse-lipid-report` → ILMU | Converts report images or extracted document text into editable lipid measurements. |
| Health summary | `generate-health-summary` → ILMU | Explains precomputed statistics and findings without creating new clinical facts. |
| Packaged nutrition-label recognition | Updated `analyse-food` label mode → ILMU Vision | Provides a fallback when barcode databases lack nutrition; included in the scanner patch pending live verification. |

### AI is not the calculator

```mermaid
flowchart TD
    U[User: photo, device display or report] --> F[Authenticated Supabase Edge Function]
    F --> A[ILMU: recognition and structured extraction]
    A --> V[Validation and reference matching]
    R[Regional references / USDA / Open Food Facts] --> V
    V --> C[Deterministic calculations and unit checks]
    C --> P[User review and confirmation]
    P --> D[(Supabase user records)]
    D --> I[Dashboard, diary and computed trends]
    I --> S[ILMU: explain computed findings]
```

Portion scaling, nutritional totals, unit conversion, progress calculation and threshold comparisons should be deterministic. This limits unnecessary AI calls and makes results easier to test. Recognition is useful, but confirmation and correct calculations are what make the record usable.

## 4. What makes Sihatkah different

| Design decision | Value to the user |
|---|---|
| Start with the health profile | The same meal can have different implications depending on what the user is monitoring. |
| Interpret the meal, not just its name | Ingredients, preparation and portions matter more than a food label alone. |
| Use cumulative nutritional awareness | Show how a meal contributes to the day, rather than simply reporting its calories. |
| Connect food and measured health data | Users can review both histories without claiming one caused the other. |
| Read existing medical devices and reports | Reduce the repeated effort of entering numbers manually. |
| Ground AI insights in actual records | Explain computed findings rather than generate generic health advice. |
| Keep the user in control | Confirm measurements, correct portions and use manual entry when recognition is uncertain. |

The claim is not that photo nutrition tracking, medical OCR or reminders are individually new. The differentiation is their integration into a condition-aware, Malaysian-oriented recording and awareness workflow.

## 5. Real user validation

Sihatkah was inspired by my father's experience with diabetes. My real-user evidence is a recording of him recording his blood pressure. This is a small but meaningful test of whether the product fits an everyday health routine.

**Evidence:** [ADD LINK TO CONSENTED REAL USER RECORDING]

The evidence should show interaction with the actual Sihatkah application, not only the physical blood pressure monitor. If the existing video does not show that interaction, add a short clip of the user confirming and saving the reading, or include a genuine statement from the user.

The real-user proof is submitted separately from the two-minute product demo. No fabricated testimonials, clinical outcomes or adoption statistics are claimed. Only share footage and measurements with the user's permission. Any seeded judge-account records are fictional demonstration data, not evidence of real patient usage.

## 6. Development process and lessons

| Challenge encountered | Development response |
|---|---|
| Unsuitable food-reference matches | Preparation-aware matching and suitability checks; reject unrelated candidates. |
| Missing sugar data | Preserve unknown nutrients and label partial estimates instead of treating missing data as zero. |
| Dry versus cooked ingredient confusion | Refine reference selection and cooking-weight handling; avoid generic yield assumptions. |
| Barcode identifies a product but nutrition is absent | Add a fallback pipeline and correct nutrient-field and serving-basis parsing in the scanner patch. |
| Lipid values incorrectly converted | Check the source unit and avoid converting an already-normalised mmol/L result again. |
| Missing days in health charts | Display actual recorded observations and keep the history available when a day is skipped. |
| Excessive technical detail on mobile | Simplify results while retaining essential estimate and missing-data indicators. |

These challenges shaped the product's guiding principle: it is better to admit that a value is unknown than to present a confident but unsupported health number.

## 7. Technical architecture

| Layer | Technology / role |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS, Lucide icons; Ocean Blue, Soft Peach and Warm Cream palette |
| Routing | React Router |
| AI | ILMU API / `ilmu-vision-v1.3` via Supabase Edge Functions |
| Nutrition references | Regional food-reference tables, USDA FoodData Central, Open Food Facts |
| Authentication | Supabase Auth, email/password |
| Database | Supabase PostgreSQL, migrations and user-scoped row-level security policies |
| Charts | Recharts and health-trend UI |
| Document reading | pdfjs-dist, Mammoth |
| PDF export | jsPDF |
| Hosting | Vercel and GitHub Pages; GitHub Actions for Pages deployment |

### Repository structure

```text
.
├── README.md
├── docs/screenshots/           # Product interface captures for this README
├── src/
│   ├── pages/                  # Onboarding, scan, diaries, insights, reports, settings
│   ├── components/             # Shared UI and recording sheets
│   ├── services/               # AI and health assessment integrations
│   ├── state/                  # Auth and application state
│   ├── data/                   # Health options and record helpers
│   └── lib/                    # Supabase client and demo backend
├── supabase/
│   ├── functions/              # AI processing and server-side integrations
│   └── migrations/             # Database schema, policies and food references
├── tests/                      # Nutrition regression tests
├── .github/workflows/          # GitHub Pages deployment
├── public/                     # App icons and manifest
└── vite.config.ts
```

### Privacy and medical safety

The supplied schema enables row-level security on the eight core personal-data tables. API secrets belong in server-side Edge Function secrets, not frontend source code. Production account isolation and consent flows must be checked on the deployed instance. Do not share private health records or credentials in this public repository.

Sihatkah supports health awareness and recording. It is not a medical device, diagnostic service or substitute for professional medical advice. AI-extracted values require review, and food estimates are not laboratory measurements.

## 8. Testing, feasibility and limitations

The scanner patch includes deterministic nutrition and product-parser regression tests. The local patch verification reported 20 nutrition tests and 11 product-parser tests passing. These are code-level checks, not proof of real-world image-recognition accuracy. Full frontend build and live integration testing of the patch were not completed in that verification environment.

| Limitation | Current approach |
|---|---|
| A photo cannot reveal exact food weight or hidden ingredients | Editable portions, clarification and estimate labels. |
| Malaysian product databases are incomplete | Barcode lookup plus label/manual fallback in the scanner patch; live coverage still needs evaluation. |
| Free sugar and other nutrient values may be missing | Keep them unknown or partial; do not silently substitute total sugar. |
| Medical OCR may misread numbers or units | Review the original measurement and confirm before saving. |
| Document formats vary | Readable PDF/DOCX text and image upload; scanned PDFs and legacy DOC are limited. |
| Short health histories cannot establish causation | Show observed trends, not causal predictions or diagnoses. |
| External services have quotas and availability constraints | Local calculations, reference caching where available, and manual recording alternatives. |

Future priorities are better local food coverage, measured-portion validation, robust multi-item photo recognition, accessible nutrition-label fallback and further consented usability testing.

## 9. Run locally

```bash
npm ci
cp .env.example .env
npm run dev
```

Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for a real backend. Without them the app uses a local demo backend and AI-backed flows are unavailable. Apply the repository migrations to the intended Supabase project and configure `ILMU_API_KEY` (optional secondary `ILMU_API_KEY2`) and `USDA_API_KEY` in Edge Function secrets. Do not put service-role or AI keys in the client environment.

```bash
npm run test:nutrition
npm run build
```

If integrating the scanner patch, also run `npm run test:products` and follow `SCANNER_FIX_NOTES.md` for backend and frontend deployment. Keep existing user records and Git history intact.

## 10. Attribution

- [ILMU AI](https://ilmu.ai/) — AI recognition, extraction and health-summary capabilities.
- [USDA FoodData Central](https://fdc.nal.usda.gov/) — nutritional reference data.
- [Open Food Facts](https://world.openfoodfacts.org/) — packaged product information; observe applicable database and image licensing requirements.
- Regional food references — retain original source attribution and verify redistribution permissions for each dataset before public release.
- [Supabase](https://supabase.com/), [React](https://react.dev/), [Vite](https://vite.dev/) and the open-source libraries listed in `package.json`.

---

<div align="center">
  <img src="docs/screenshots/logo.png" width="56" alt="Sihatkah" />
  <p><strong>Sihatkah — Know better. Live healthier.</strong></p>
  <p>Built for the everyday moments that make health management matter.</p>
</div>

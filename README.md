<div align="center">

<img src="docs/sihatkah-logo.svg" alt="Sihatkah logo" width="96"/>

# Sihatkah

### *Know better. Live healthier.*

**AI-Powered Personalised Nutrition & Health Monitoring Companion**

Developer: **Group 888 (Tan Yin Le)** · Competition: **ILMUcode: Jom Bina 2026**

🌐 **[Live Application](https://sihatkah.vercel.app/)** · 🌐 **[GitHub Pages](https://yinle123456.github.io/Sihatkah-ILMUcode/)** · 📦 **[Repository](https://github.com/YinLe123456/Sihatkah-ILMUcode)** · 🎬 **[Demo Video](https://www.youtube.com/watch?v=iN8GzfkpumQ)**  · 👤 **[Real User Proof](https://drive.google.com/drive/folders/1jwTF0bF6ICgRmspbyyIS4wTriCg72ptO?usp=sharing)** 

| Submission material | Link / details |
|---|---|
| Live application | https://sihatkah.vercel.app/ |
| Demo video (maximum 2 minutes) | https://www.youtube.com/watch?v=iN8GzfkpumQ |
| Repository | https://github.com/YinLe123456/Sihatkah-ILMUcode |
| Real user proof | https://drive.google.com/drive/folders/1jwTF0bF6ICgRmspbyyIS4wTriCg72ptO?usp=sharing |
| Demo account (optional) | Email: sihatkah.demo@example.com  Password: abc@1234 |

**Target user:** Malaysian adults managing diabetes, hypertension or high cholesterol who want a simpler way to understand everyday food choices and record health measurements.

> **Try it:** open the live application, register, complete your health profile, then tap **Record → Scan Meal**. Review the analysis, confirm your portion, save the meal and open your diary.

---

## Try Sihatkah — Judges' Demo Access

**Live application:** [sihatkah.vercel.app](https://sihatkah.vercel.app/) · [GitHub Pages mirror](https://yinle123456.github.io/Sihatkah-ILMUcode/)

**How to access:** open the login page and tap the **Explore Demo Account** button — no registration, no onboarding and no email verification needed. The button performs a secure, single-use ticket exchange against the production Supabase backend; the demo password is never present in the frontend or this repository. Judges who prefer classic credentials can use the private email/password provided with the submission materials.

**What's inside — a fictional five-day dataset (3–7 December 2026)** for a 48-year-old male profile managing type 2 diabetes, hypertension and high cholesterol, generated with Sihatkah's own nutrition reference system:

| Dataset | Contents |
|---|---|
| Food Diary | 18 Malaysian meals and beverages with portion sizes and per-nutrient estimates (calories, carbs, sugar, free sugar where supported, protein, fat, saturated fat, fibre, sodium) — some days within the personalised references, others approaching or exceeding sodium/saturated-fat limits |
| Blood glucose | 9 readings with fasting (before breakfast) and 2-hours-after-lunch contexts |
| Blood pressure | 9 morning/evening readings showing a downward trend across the period |
| Cholesterol | One fasting lipid panel (4 December) with lab reference ranges |
| Medication | Two clearly labelled demo schedules with completed, missed and upcoming doses |
| Daily routine | 5 recurring activities with completed, missed and today-incomplete states |

**Recommended features to explore:** the personalised dashboard, Food Diary and Health Diary, blood glucose and blood pressure trend charts, cholesterol history, medication reminders (mark one as done — it persists), daily routines, AI-generated health summaries, and the multi-page PDF health report (Profile → Health Reports). Judges can also scan their own food photos or barcodes, adjust portions, record measurements manually, and save new records — the account is fully interactive, not read-only.

All records in the demo account are **fictional demonstration data** shown with an in-app "Demonstration Account" notice. They are separate from, and must not be confused with, the genuine [Real User Validation](#8-real-user-validation).

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth%20%2B%20Postgres%20%2B%20Edge%20Functions-3FCF8E?logo=supabase&logoColor=white)
![ILMU AI](https://img.shields.io/badge/ILMU%20AI-ilmu--vision--v1.3-4F46E5)
![ILMUcode](https://img.shields.io/badge/Built%20with-ILMUcode-0F172A)
![USDA FoodData Central](https://img.shields.io/badge/USDA-FoodData%20Central-2E7D32)
![Open Food Facts](https://img.shields.io/badge/Open%20Food%20Facts-F5A623)
![GitHub Pages](https://img.shields.io/badge/Hosted%20on-GitHub%20Pages-181717?logo=github)

</div>

---

## Table of Contents

1. [The Story Behind Sihatkah](#1-the-story-behind-sihatkah)
2. [Problem Statement](#2-problem-statement)
3. [Target Users](#3-target-users)
4. [Our Solution](#4-our-solution)
5. [Visual Application Walkthrough](#5-visual-application-walkthrough)
6. [How ILMUcode and ILMU AI Are Used](#6-how-ilmucode-and-ilmu-ai-are-used)
7. [What Makes Sihatkah Different](#7-what-makes-sihatkah-different)
8. [Real User Validation](#8-real-user-validation)
9. [Development Journey and Challenges](#9-development-journey-and-challenges)
10. [Technical Architecture](#10-technical-architecture)
11. [Testing and Validation](#11-testing-and-validation)
12. [Privacy, Responsible AI and Medical Safety](#12-privacy-responsible-ai-and-medical-safety)
13. [Honest Limitations](#13-honest-limitations)
14. [Installation and Deployment](#14-installation-and-deployment)
15. [Future Improvements](#15-future-improvements)
16. [Attribution](#16-attribution)

---

## 1. The Story Behind Sihatkah

Sihatkah began with my father.

He lives with diabetes, and watching him manage it day to day showed me how much quiet, invisible work is involved in eating well: standing in the kitchen wondering whether today's rice is "a lot of sugar", squinting at a blood pressure monitor and then trying to remember the numbers long enough to write them down, and juggling advice for diabetes, blood pressure and cholesterol all at once — because they do not come alone.

The questions he faces every day are the same questions millions of Malaysians face, and the honest answers are surprisingly hard to get:

- **Rice barely contains any dietary sugar, yet it is almost entirely digestible carbohydrate.** A plate of rice can look "sugar-free" on a food label while still having one of the largest effects on blood glucose after a meal. Labels taught us to fear sugar; they rarely taught us to understand carbohydrates.
- **A meal photograph tells you nothing at a glance.** Anyone can see it is rice with curry and a drink. Almost nobody can estimate the carbohydrate, sodium and saturated fat behind it.
- **The hidden parts of cooking change everything.** The oil in a roti canai, the coconut milk in a rendang, the sauces and seasonings in a hawker dish — none of them are visible in a photo, yet all of them reshape the nutrition estimate.
- **Health measurements stay trapped on devices.** A blood pressure reading lives on the monitor's little screen for a few seconds, then disappears into memory. There is no useful history unless somebody diligently copies it somewhere.
- **Multiple chronic conditions pull in multiple directions.** Diabetes asks about carbohydrate and sugar; hypertension asks about sodium; high cholesterol asks about saturated fat. Managing them together means holding several mental rulebooks at once.

Sihatkah is my attempt to carry some of that burden — to help people **know better**, so they can **live healthier**.

---

## 2. Problem Statement

### 2.1 Difficulty Understanding Nutritional Intake

Most people cannot estimate the calories, carbohydrates, sugar, sodium or saturated fat in their everyday meals. Malaysian hawker dishes, home-cooked food and local packaged products make this harder still: portion sizes vary stall to stall, and recipes vary household to household. Nutritional awareness ends up depending on guesswork.

### 2.2 Lack of Personalised Nutritional Awareness

Generic calorie counters treat every user the same. But the nutritional considerations that matter depend on the person:

| Condition | What really matters |
|---|---|
| Diabetes | Total carbohydrate, digestible starch, meal patterns — not just "sugar" |
| Hypertension | Sodium and saturated fat |
| High cholesterol | Saturated fat, lipid patterns |
| General wellness | Balanced overall intake |

A person managing diabetes needs to understand that a low-sugar meal can still be a high-carbohydrate meal. Most tools never make that distinction visible.

### 2.3 Fragmented Health Information

Food records, blood glucose readings, blood pressure readings, cholesterol lab reports and medication schedules usually live in different places: a phone's notes app, paper logbooks, the device's own memory, hospital printouts. No single picture of the day exists, so patterns across meals and measurements are hard to see.

### 2.4 Manual Recording Burden

Typing ingredients, looking up nutrition numbers, and re-keying device readings is tedious enough that most people stop doing it. Any tool that demands more manual entry than it saves will be abandoned within weeks — especially by older users.

### 2.5 Malaysian Food Recognition

Global nutrition databases have incomplete and inconsistent coverage of Malaysian dishes and packaged products. Local names ("nasi lemak", "teh tarik", "Maggi Kari") often return nothing or the wrong match, and packaged products from regional brands may be missing entirely.

These five problems together shaped Sihatkah's design: recognition instead of typing, personalisation instead of generic targets, one connected record instead of five disconnected ones, and user-confirmed AI instead of blind automation.

---

## 3. Target Users

Sihatkah is built for:

- **Individuals managing diabetes** — carbohydrate and sugar awareness, blood glucose tracking
- **Individuals managing hypertension** — sodium awareness, blood pressure tracking
- **Individuals managing high cholesterol** — saturated fat awareness, lipid panel history
- **Individuals interested in general wellness** — everyday nutrition and measurement records
- **Family members and caregivers** — supporting parents and relatives with everyday health management

> **Primary target user:** individuals managing chronic health conditions who need a convenient way to understand their nutritional intake and monitor everyday health measurements.

---

## 4. Our Solution

Sihatkah connects four capabilities into one mobile-first application:

1. **AI-powered recognition** — ILMU Vision interprets food photos, packaged product labels, medical device displays and laboratory reports.
2. **Nutritional reference data** — a Malaysian food reference database (MyFCD-based, with hawker-food references), USDA FoodData Central, and Open Food Facts for packaged products.
3. **Personalised health awareness** — onboarding conditions and nutrition targets change what the app emphasises for each user.
4. **Persistent health records** — Supabase stores every confirmed record so history, trends and reports survive across sessions and devices.

The core philosophy:

> **Capture with AI. Calculate with code. Confirm with the user. Learn from recorded history.**

Sihatkah is **not** a generic calorie calculator, and it is **not** a chatbot. AI interprets images and phrases findings; deterministic code performs every nutrition calculation, unit conversion, threshold comparison and validation; and the user confirms anything important before it is saved.

---

## 5. Visual Application Walkthrough

All screenshots below were captured from the running application using a dedicated fictional demonstration account ("Demo User"). No real user data appears in any screenshot.

### Stage 1 — Welcome and Personalised Onboarding

<p align="center">
  <img src="docs/screenshots/welcome.png" width="23%" alt="Welcome screen">
  <img src="docs/screenshots/onboarding-profile.png" width="23%" alt="Personal profile onboarding">
  <img src="docs/screenshots/onboarding-conditions.png" width="23%" alt="Health condition selection">
  <img src="docs/screenshots/onboarding-monitoring.png" width="23%" alt="Monitoring preferences">
</p>
<p align="center">
  <img src="docs/screenshots/onboarding-assessment.png" width="45%" alt="Health assessment result">
  <img src="docs/screenshots/onboarding-reminders.png" width="45%" alt="Reminder preferences">
</p>

Personalisation begins **before** the first meal is ever recorded. Onboarding (six steps) collects age, sex, body measurements and activity level, then asks which conditions the user manages. Those selections immediately change what the app prioritises: choosing *Diabetes* and *High blood pressure* surfaces carbohydrate/sugar and sodium awareness across the whole app, and generates nutrition targets — a calculated energy estimate from the profile, plus condition-appropriate references such as the 2,000 mg/day sodium reference. A final assessment screen shows the user everything that was derived, with each section editable.

### Stage 2 — Personalised Dashboard

<p align="center">
  <img src="docs/screenshots/dashboard.png" width="32%" alt="Dashboard with recorded data">
  <img src="docs/screenshots/record-menu.png" width="32%" alt="Record Your Health sheet">
  <img src="docs/screenshots/record-scan-type.png" width="32%" alt="Scan type selection">
</p>

The dashboard brings the day together in one screen: latest glucose and blood pressure readings with plain-language reference status ("Within reference"), nutrition progress against personalised targets, medication adherence, routines and daily guidance. The **Record** sheet routes every type of input — AI food scan, manual entry, blood test report — from one place.

### Stage 3 — AI Food Recognition

<p align="center">
  <img src="docs/screenshots/food-scan-upload.png" width="32%" alt="Food scanner upload interface">
  <img src="docs/screenshots/food-scan-barcode.png" width="32%" alt="Barcode and product name panels">
  <img src="docs/screenshots/food-diary.png" width="32%" alt="Food Diary with scanned meal">
</p>

The Smart Food Scan accepts a camera photo or gallery upload, and the same page hosts barcode lookup and packaged-product name search. ILMU Vision identifies dishes, individual ingredients, side dishes and beverages in one photo — the vision prompt explicitly instructs the model to recognise *every distinct edible item* (main dish, sides, drinks) with per-item portions, so a table with rice, curry and tea is analysed as three items, not one blur.

### Stage 4 — Intelligent Nutrition Analysis

<p align="center">
  <img src="docs/screenshots/barcode-product-top.png" width="32%" alt="Packaged product result with portion controls">
  <img src="docs/screenshots/barcode-nutrition.png" width="32%" alt="Nutritional breakdown">
  <img src="docs/screenshots/barcode-save.png" width="32%" alt="Save meal with projections">
</p>

Nutritional results are never accepted raw from AI. Each AI-identified ingredient is matched to a nutritional reference (Malaysian/MyFCD-based references first, then USDA FoodData Central), and **deterministic code** scales per-100 g reference values by the portion the user selects. Portion adjustment (½ / 1 / 1½ servings, custom servings, or an exact gram weight) recalculates every nutrient locally — no new AI call, no re-guessing.

The analysis also keeps the distinctions that matter: **total sugar** (what a label shows), **free sugar** (added sugars, tracked separately and shown as "Unavailable" when reference data does not cover it), **carbohydrates** (the full starch-and-sugar total). Rice is the built-in example: a plain rice serving reports almost no dietary sugar but a large carbohydrate total, and the app explains in plain language why that still matters for blood glucose.

### Stage 5 — Personalised Nutritional Warnings

<p align="center">
  <img src="docs/screenshots/food-health-awareness.png" width="45%" alt="Blood glucose awareness panel">
  <img src="docs/screenshots/barcode-projected.png" width="45%" alt="Projected daily totals before saving">
</p>

Before a meal is saved, Sihatkah shows two personalised layers:

- **Condition awareness** — for a user with diabetes, the app explicitly explains that this noodle product's 1.8 g of total sugar sits beside ~50 g of carbohydrates, and that digestible starch can raise blood glucose even when sugar looks low.
- **Projected daily intake** — "If you eat this meal" projects the day's totals *including* this meal against targets (e.g. sodium 360 mg shown against the 2,000 mg reference), because a meal should be judged in the context of what has already been eaten today, not in isolation.

Warnings appear **before confirmation**, so the user can adjust the portion and watch the projection change before committing. Warnings communicate applicable nutritional references — they do not diagnose or prescribe.

### Stage 6 — Intelligent Barcode and Packaged Food Analysis

<p align="center">
  <img src="docs/screenshots/food-scan-barcode.png" width="32%" alt="Barcode entry and product name search">
  <img src="docs/screenshots/barcode-product-result.png" width="32%" alt="Identified product with nutrition">
  <img src="docs/screenshots/lipid-report-upload.png" width="32%" alt="AI label scanning entry point">
</p>

Malaysian packaged foods are poorly covered by global databases, so no single lookup method is trusted alone. Sihatkah combines four, in order:

1. **Barcode lookup** — validated locally (EAN/UPC checksum, leading-zero handling) before any network call, then resolved against Open Food Facts.
2. **Product name search** — full-text Open Food Facts search with Malaysian brand/flavour patterns ("MAGGI Kari 79 g").
3. **Nutritional references** — the Malaysian reference database fills gaps for local products.
4. **AI nutrition label scanning** — ILMU Vision reads a photo of the printed label (English or Bahasa Melayu), selecting one column only (per 100 g or per serving, never mixed), converting kJ→kcal and salt→sodium only where rules allow, and returning *unknown* for anything unreadable rather than guessing.

Coverage is **not** universal: when a barcode is not found, the app says so plainly and offers the search and label-scanning fallbacks rather than inventing a result.

### Stage 7 — AI Medical Device Scanner

<p align="center">
  <img src="docs/screenshots/device-select.png" width="32%" alt="Device selection">
  <img src="docs/screenshots/device-scan-bp.png" width="32%" alt="Blood pressure monitor scanner">
  <img src="docs/screenshots/manual-entry-bp.png" width="32%" alt="Confirmed blood pressure form">
</p>

The health measurement flow offers device scanning for glucose meters, blood pressure monitors, weighing scales and thermometers. ILMU Vision reads the numeric display in the device photo (glucose in mmol/L or mg/dL; systolic/diastolic/pulse in mmHg and bpm; weight in kg; temperature in °C) and returns structured values — which always land in an **editable confirmation form** before anything is saved. The user reviews, corrects if needed, and confirms; the app never stores an unreviewed machine reading.

### Stage 8 — AI Blood Test Report Scanner

<p align="center">
  <img src="docs/screenshots/lipid-report-upload.png" width="45%" alt="Laboratory report upload interface">
  <img src="docs/screenshots/manual-entry-glucose.png" width="45%" alt="Measurement confirmation form">
</p>

A laboratory lipid report photo is processed by a dedicated Edge Function: ILMU Vision extracts the printed lipid panel — total cholesterol, LDL, HDL, triglycerides — along with the printed units (mmol/L or mg/dL), and deterministic code converts mg/dL to mmol/L using the fixed factor 18.0182 (covered by an automated test). Extracted values are presented for review and confirmation; unreadable results are never guessed. Only fictional sample reports were used in development and documentation.

### Stage 9 — Connected Health History

<p align="center">
  <img src="docs/screenshots/food-diary.png" width="32%" alt="Food Diary">
  <img src="docs/screenshots/health-diary.png" width="32%" alt="Health Diary">
  <img src="docs/screenshots/medication-taken.png" width="32%" alt="Medication completion tracking">
</p>

Every confirmed record — meals, glucose, blood pressure, lipid panels, medication intake, routines — is stored in Supabase Postgres under the user's account and remains available across sessions and devices. The Food Diary shows per-day nutrition against targets with a date navigator; the Health Diary unifies all record types per day with search and filters; medication records show schedule, reminders and completion tracking.

### Stage 10 — Health Trends and AI Insights

<p align="center">
  <img src="docs/screenshots/insights.png" width="23%" alt="Health insights overview">
  <img src="docs/screenshots/insights-trends.png" width="23%" alt="Trend charts">
  <img src="docs/screenshots/insights-ai-summary.png" width="23%" alt="AI health summary">
  <img src="docs/screenshots/insights-nutrition.png" width="23%" alt="Nutrition insights">
</p>

The Insights page turns records into understandable history: latest and average readings, blood glucose and blood pressure trend charts, and nutrition averages per meal. Trend charts handle missing dates honestly — gaps are left blank, and longer ranges show per-day or per-month averages, with an explicit note that trends describe the user's records only.

The **Smart Health Summary** button generates an ILMU-powered narrative, but the design keeps a strict boundary: **statistics are computed in code from confirmed records; AI only phrases those computed findings**. The app never claims to predict or diagnose — the summary itself carries the disclaimer.

### Stage 11 — Medication and Daily Routines

<p align="center">
  <img src="docs/screenshots/medication.png" width="32%" alt="Medication schedule with reminders">
  <img src="docs/screenshots/medication-add.png" width="32%" alt="Add medication form">
  <img src="docs/screenshots/medication-taken.png" width="32%" alt="Dose completion tracking">
</p>

Medication management covers schedule creation (name, type, dosage, frequency, times, days), per-dose reminders (in-app), and honest completion tracking — a dose only counts as taken when the user confirms it, and only then does it count as missed. Daily routines round out the picture by tracking recurring health activities. These features complement nutritional awareness: measurements, meals and medication together form the day's complete record.

### Stage 12 — Health Reports

<p align="center">
  <img src="docs/screenshots/reports.png" width="32%" alt="Report builder">
  <img src="docs/screenshots/reports-preview.png" width="32%" alt="Report preview">
  <img src="docs/screenshots/reports-generated.png" width="32%" alt="Generated report">
</p>

Health Reports compile a chosen period (7/30 days or custom) of confirmed records into a structured summary — measurements with timestamps, estimated nutrition with target sources, medication history — with per-section toggles and explicit consent checkboxes for both generating and externally sharing the report. PDF export produces a document a user can bring to a clinician. The report itself states: *measurements are actual recorded values; nutritional values are estimates; the report contains no medical diagnosis*. Organised records like these can support more productive conversations with healthcare professionals.

---

## 6. How ILMUcode and ILMU AI Are Used

Two distinct roles, kept deliberately separate:

- **ILMUcode** is the development platform used to build and iterate Sihatkah — scaffolding the React/TypeScript/Vite codebase, implementing the Supabase schema and Edge Functions, debugging nutrition calculations, and refining the vision prompts and deterministic validation layers through the hackathon's 63-commit development history.
- **ILMU AI models** (`ilmu-vision-v1.3` via `https://api.ilmu.ai/v1/chat/completions`) are the intelligence powering features *inside* the application, called only from server-side Supabase Edge Functions so the API key never reaches the browser.

### 6.1 Feature-by-Feature ILMU Integration

All five Edge Functions live in `supabase/functions/` and require a Supabase user JWT — every ILMU call is authenticated and server-side.

#### a) Food image recognition — `analyse-food`

| Aspect | Detail |
|---|---|
| Input to ILMU | Meal photograph, with a detailed system prompt requesting every distinct edible item, portion estimates with edible weights, preparation method, side dishes and beverages, and a category (`meal`, `beverage`, `packaged_snack`) |
| ILMU processes | Multi-item dish/component identification with structured JSON output (temperature 0) |
| Returned | Per-item names, quantities and preparation notes |
| Validation | Each item is matched against nutritional references by deterministic code; unmatchable items fall back to a manual reference picker shown to the user; nothing enters the nutrition totals unmatched |
| User benefit | A full Malaysian meal — rice, dishes, drinks — analysed from one photo instead of manual entry |

#### b) Ingredient identification & recipe/preparation reasoning — `analyse-food`

| Aspect | Detail |
|---|---|
| Input to ILMU | The identified dish name plus photo context |
| ILMU processes | Preparation reasoning (e.g. fried vs. steamed), hidden ingredient awareness (cooking oil, sauces, seasonings) |
| Returned | Preparation flags and clarification questions |
| Validation | Clarification questions are shown to the user as structured choices; the chosen answers adjust the deterministic calculation, not the model's guess |
| User benefit | Cooking oil, sauces and seasonings — invisible in a photo — become explicit choices |

#### c) Dynamic clarification questions — `analyse-food`

| Aspect | Detail |
|---|---|
| Input to ILMU | Ambiguous recognition results (e.g. drink type unclear, portion basis uncertain) |
| ILMU processes | Generates targeted, meal-specific clarification questions |
| Returned | Question text with answer options |
| Validation | User answers feed deterministic recalculation; the barcode flow additionally generates *targeted* clarifications tied to the identified product |
| User benefit | The app asks about exactly what is uncertain, instead of silent guessing |

#### d) Nutritional reference matching — `analyse-food` + local database

| Aspect | Detail |
|---|---|
| Input | AI-identified ingredient names (e.g. "roti canai", "teh tarik") |
| Processing | Deterministic matching against the Malaysian food reference tables (MyFCD-based, with hawker-food and Malaysian-dish batches in migrations `0005`–`0007`), with curated dish aliases mapping local names to canonical references, then USDA FoodData Central search |
| Returned | Per-100 g reference values: energy, carbohydrate, sugar, protein, fat, saturated fat, fibre, sodium |
| Validation | Matched references are cached; misses surface a manual reference picker; the chosen reference is displayed to the user with its source |
| User benefit | Local dishes map to real reference data rather than generic Western equivalents |

#### e) Nutrition label extraction — `analyse-food` (label mode)

| Aspect | Detail |
|---|---|
| Input to ILMU | Photo of a printed nutrition label (English or Bahasa Melayu), high detail |
| ILMU processes | Column selection (per 100 g/ml preferred; one column only — never mixing serving and 100 g, or dry and prepared columns), kJ→kcal conversion when kcal is not printed, salt→sodium only via the fixed ×400 rule when sodium is absent |
| Returned | Structured JSON: name, basis, serving weight, and per-nutrient values or `null` for anything unreadable |
| Validation | Values pass through the same deterministic scaling/validation as database references; missing nutrients remain explicitly "Unavailable" |
| User benefit | Any Malaysian packaged product can be analysed from its label, even when no database has it |

#### f) Medical device reading extraction — `analyse-device`

| Aspect | Detail |
|---|---|
| Input to ILMU | Photo of a device display (glucose meter, BP monitor, scale, thermometer), device type provided as context |
| ILMU processes | Reading the numeric display and returning structured values with units |
| Returned | e.g. systolic/diastolic/pulse in mmHg/bpm; glucose in mmol/L or mg/dL |
| Validation | Values land in an editable confirmation form; mg/dL glucose is converted to mmol/L by code with the fixed 18.0182 factor (unit-tested); nothing saves without user confirmation |
| User benefit | Device readings become records without manual transcription |

#### g) Blood report extraction — `analyse-lipid-report`

| Aspect | Detail |
|---|---|
| Input to ILMU | Photo of a laboratory lipid report (image or rasterised PDF page) |
| ILMU processes | Extraction of total cholesterol, LDL, HDL, triglycerides with printed units |
| Returned | Structured lipid panel with per-value units |
| Validation | Deterministic mg/dL→mmol/L conversion (÷18.0182, unit-tested); extracted values are shown for user review and confirmation; unreadable values are never invented |
| User benefit | Lab results join the health history instead of staying on paper |

#### h) Personalised health summaries — `generate-health-summary`

| Aspect | Detail |
|---|---|
| Input to ILMU | **Computed** statistics from the user's confirmed records for the selected period (averages, counts, nutrition estimates) — never raw records |
| ILMU processes | Phrasing the findings into a readable, supportive narrative |
| Returned | Summary text |
| Validation | The UI labels it explicitly: *statistics are computed from your records; AI text only phrases these computed findings; never a diagnosis* |
| User benefit | Numbers become sentences a non-technical user can act on |

A fifth Edge Function, `transcribe-record`, supports voice-recorded health entries using the same multimodal model configuration.

### 6.2 Why Calculations Stay in Code

Nutritional math, unit conversions, threshold comparisons and validation are deliberately **not** left to the AI:

- **Reproducibility** — the same inputs must always produce the same outputs; a health tool that recalculates differently each time is unusable.
- **Auditability** — every number on screen traces to a reference value, a scale factor and a conversion rule, not to a model's sampled text.
- **Safety** — a hallucinated sodium value or a misread glucose unit could mislead someone managing a chronic condition. Fixed conversion factors (mg/dL→mmol/L ÷ 18.0182, kJ→kcal, salt→sodium ×400) are deterministic and regression-tested.
- **Honesty about gaps** — when reference data lacks a nutrient, the app shows "Unavailable" instead of letting the model invent one.

### 6.3 AI Processing Architecture

```mermaid
flowchart TB
    subgraph Client["React + TypeScript App (mobile-first PWA)"]
        UI["User interfaces: Dashboard / Food Scan / Diaries / Insights / Medication / Reports"]
        VALID["Deterministic engine: portion scaling, unit conversion, threshold checks, barcode checksum, reference caching"]
        DB["Supabase JS client"]
        UI --> VALID --> DB
    end

    subgraph Edge["Supabase Edge Functions (user JWT required, server-side ILMU keys)"]
        AF["analyse-food<br/>food photo · barcode · product search · label scan"]
        AD["analyse-device<br/>device display reading"]
        ALR["analyse-lipid-report<br/>laboratory lipid panel"]
        GHS["generate-health-summary<br/>computed stats → narrative"]
    end

    ILMU["ILMU AI API<br/>ilmu-vision-v1.3 (api.ilmu.ai)"]
    MYFCD[("Malaysian food reference DB<br/>Postgres (MyFCD + hawker batches)")]
    USDA["USDA FoodData Central"]
    OFF["Open Food Facts"]
    SUPA[("Supabase Postgres + Auth + RLS")]

    AF <--> ILMU
    AD <--> ILMU
    ALR <--> ILMU
    GHS <--> ILMU
    AF --> MYFCD
    AF --> USDA
    AF --> OFF
    DB <--> SUPA
    Client -. images & computed stats .-> Edge
    Edge -. structured JSON, unknown values kept null .-> Client
```

---

## 7. What Makes Sihatkah Different

1. **Beyond calorie tracking** — nutrition is interpreted through the lens of the user's own conditions. Choosing diabetes in onboarding changes what every subsequent screen emphasises.
2. **Beyond sugar monitoring** — the app teaches the carbohydrate–glucose relationship explicitly: a "low sugar" noodle product is flagged for its ~50 g of carbohydrate, with portion size framed as mattering as much as sugar.
3. **Beyond food recognition** — identification is only step one. Preparation methods, hidden cooking ingredients (via clarification questions), ingredient-level reference matching and portion recalculation complete the estimate.
4. **Preventive nutritional awareness** — projected daily intake is shown *before* a meal is saved, in the context of the day's existing records — so the user can adjust the portion while it still matters.
5. **Malaysian food relevance** — local dishes, hawker references, local brand patterns in product search, and Bahasa Melayu label support.
6. **Multiple recognition methods** — one platform recognises food photographs, packaged product labels/barcodes, medical device displays and laboratory documents.
7. **Connected health records** — nutrition, glucose, blood pressure, cholesterol, medication and routines live in one database with one timeline, not five disconnected apps.
8. **AI-assisted but user-confirmed** — every medical reading and meal passes an explicit review-and-confirm step before saving.
9. **AI and deterministic programming working together** — ILMU interprets images and phrases findings; code performs every calculation, conversion, threshold check and validation, with automated regression tests.

*Sihatkah does not claim to be the first application in the world to implement any individual feature; the contribution is the integrated, condition-aware, Malaysia-first implementation of them together.*

---

## 8. Real User Validation

> 🎬 **Real User Proof video:** *(placeholder — add link)*
>
> 📷 **Real User Proof screenshot:** *(placeholder — upload image here)*

Sihatkah was inspired by my father's experience managing diabetes, and he has tested the application in real, everyday use: he recorded his own blood pressure measurements using the health measurement flow — the same capture → review → confirm → save path documented in Stage 7 above.

That task demonstrates genuine practical usage by the app's primary target user: a person managing a chronic condition, recording a real health measurement on his own, into a tool built for exactly that purpose. It is a small task by design — convenient everyday recording is the core promise of Sihatkah.

**Consent and privacy statement:** this testing is documented with my father's knowledge and consent. His personal identity and health details are not disclosed in this repository, and no real measurement values are published. The screenshots in this README use only a fictional demonstration account.

**Honest scope:** one real user has tested one core flow. The demonstration records visible in some screenshots (the "Demo User" account) are fictional and exist solely to exercise the interface — they are clearly separated from, and must not be read as, real user adoption or outcomes. No testimonials, satisfaction scores or additional user studies are claimed.

---

## 9. Development Journey and Challenges

The 63-commit development history reflects a build → observe → fix loop. The challenges below shaped the final design:

- **Malaysian food reference matching** — early matching against generic databases produced wrong or missing dishes. This led to the dedicated Malaysian reference migrations (MyFCD-based batches, a hawker-food reference table, food DB extensions) and a curated dish-alias layer mapping local names ("roti canai" → canonical references, with USDA fallbacks like "paratha").
- **Raw vs cooked ingredient conversions** — matching a dish name to a raw-ingredient reference produced wildly wrong totals. Fixes introduced cooked-dish and per-component references, and the vision prompt was strengthened to request edible (as-served) weights.
- **Portion estimation** — portion guesses from photos alone were unreliable. The final design makes portion an explicit user control (servings or exact grams) and recalculates locally, with the UI stating plainly that photo weight is always an estimate.
- **Hidden cooking ingredients** — oil, sauces and seasonings are invisible in photos. This motivated the AI clarification-question flow, turning hidden factors into explicit user choices.
- **Barcode nutrition retrieval** — barcode lookups initially failed on real Malaysian products due to checksum variants (UPC-A leading zeros), package-vs-serving column mix-ups, and prepared-vs-as-sold values. Fixes (commit `80ea66b`) added strict local barcode validation, as-sold column enforcement and variant fallbacks — all now covered by automated tests.
- **Missing nutritional information** — many references lack fibre or free sugar. The app now displays "Unavailable" with an honest reason instead of fabricating values.
- **Total sugar vs free sugar** — labels report total sugar; free sugar requires added-sugar data that references rarely have. Sihatkah tracks them as separate fields and shows free sugar as a target only when data exists (migration `0009_free_sugar_target.sql`).
- **Multiple food and beverage recognition** — single-dish assumptions missed drinks and sides. Commits `abe0d52` and `3abde8a` strengthened the multi-item recognition rule in the vision prompt and the diary display.
- **Blood report unit conversion** — reports arrive in either mmol/L or mg/dL. The fixed 18.0182 conversion factor is applied in code and covered by a regression test.
- **Health trend charts with missing dates** — sparse records made charts misleading. Charts now leave missing days blank and aggregate longer ranges per day/month, with an explanatory note.
- **Supabase persistence** — the schema grew through ten migrations (auth profiles, health records, nutrition targets, food references, RLS) so that every confirmed record survives sessions, sign-outs and devices.
- **Mobile responsiveness** — the UI is designed mobile-first and was iterated on a phone-sized viewport throughout (all screenshots in this README are 390×844 captures).

---

## 10. Technical Architecture

### 10.1 Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, Recharts, lucide-react, jsPDF (report export), pdfjs-dist (report PDF parsing), mammoth (document parsing) |
| Development platform | **ILMUcode** |
| In-app AI | **ILMU AI** (`ilmu-vision-v1.3`, server-side only) |
| Auth | Supabase Authentication (email + password, `handle_new_user()` profile provisioning trigger) |
| Database | Supabase PostgreSQL (10 migrations, row-level security on all user tables) |
| Serverless | Supabase Edge Functions (Deno): `analyse-food`, `analyse-device`, `analyse-lipid-report`, `generate-health-summary`, `transcribe-record` |
| Nutrition references | Malaysian food reference DB (MyFCD-derived, in Postgres), USDA FoodData Central, Open Food Facts |
| Hosting | GitHub Pages · Vercel/Netlify configs included |
| Testing | Node-based deterministic test suites (`tests/`) |

> **Demo mode:** with no Supabase env vars configured, the app runs against a localStorage-backed mock (any email/password signs into a local demo account). AI-backed flows are disabled in demo mode and direct the user to manual entry instead of producing fabricated data. With env vars present, the app talks to the live Supabase project.

### 10.2 System Architecture

```mermaid
flowchart LR
    U([User]) --> UI["Mobile-first UI<br/>React + TypeScript + Tailwind"]
    UI --> AUTH["Supabase Auth<br/>user JWT"]
    UI --> AI["AI recognition flows<br/>food · label · device · report"]
    AI --> EF["Supabase Edge Functions<br/>analyse-food / analyse-device /<br/>analyse-lipid-report / generate-health-summary"]
    EF --> ILMU["ILMU AI API<br/>ilmu-vision-v1.3"]
    EF --> REF["Nutrition references<br/>Malaysian DB · USDA · Open Food Facts"]
    UI --> CALC["Deterministic calculation & validation<br/>portion scaling · unit conversion · thresholds · checksums"]
    CALC --> CHECK{User<br/>confirms?}
    CHECK -- yes --> DB[("Supabase Postgres<br/>+ RLS per-user isolation")]
    CHECK -- no --> UI
    DB --> INS["Dashboard · Diaries · Trends ·<br/>AI insights · Reports · PDF export"]
    INS --> U
```

### 10.3 Repository Structure

```
Sihatkah-ILMUcode/
├── src/
│   ├── pages/                  # Dashboard, FoodScan, Diaries, Insights, Medication,
│   │                           # Reports, Onboarding, Profile, Auth pages…
│   ├── components/             # MedicalDeviceScan, RecordBottomSheet, sheets & cards
│   ├── services/               # foodAnalysis, deviceAnalysis, lipidReport,
│   │                           # healthAssessment (Edge Function clients)
│   ├── state/                  # Auth, Records, Medication, Onboarding, Routine contexts
│   ├── lib/                    # Supabase clients (live + demo-mode mock)
│   └── data/                   # Health options & record definitions
├── supabase/
│   ├── functions/              # analyse-food, analyse-device, analyse-lipid-report,
│   │                           # generate-health-summary, transcribe-record
│   └── migrations/             # 0001–0010: schema, RLS, food references,
│                               # Malaysian batches, free sugar, cholesterol category
├── tests/                      # nutrition-engine.test.mjs, product-nutrition.test.mjs
├── docs/screenshots/           # Application screenshots used in this README
└── vite.config.ts              # VITE_PAGES_BASE-aware build (GitHub Pages/Vercel)
```

---

## 11. Testing and Validation

### 11.1 Automated Tests

Two deterministic suites run locally with **no network access** (fixtures only):

```
npm run test:nutrition   # nutrition engine — 20 tests, all passing
npm run test:products    # product/barcode engine — 11 tests, all passing
```

Verified behaviours include: partial sugar sums counting only ingredients with values and flagging missing ones; mg/dL→mmol/L conversion using the 18.0182 factor; mmol/L pass-through; missing nutrients staying `null` through scaling; duplicate-ingredient rejection; lipid panel JSON round-trips; as-sold nutrition never replaced with prepared-column data; product identity and nutrition coming from the same selected product; barcode check-digit, UPC-A leading-zero and invalid-input handling; package vs serving quantity separation; and missing label nutrition remaining unknown (mg never re-converted).

### 11.2 Live Integration Testing (manual)

- Barcode/product lookup against live Open Food Facts (verified with real Malaysian products, e.g. MAGGI Kari — captured in Stage 6).
- ILMU Vision flows exercised end-to-end through the Edge Functions during development (food scan, device scan, lipid report, health summary — the AI summary in Stage 10 is a live capture).
- Database persistence verified across sessions, sign-out/sign-in and reloads.
- User account isolation verified: records are scoped per authenticated user (enforced by Supabase RLS policies in migrations `0002`–`0008`).
- Responsive interface tested on a 390×844 mobile viewport (all README screenshots).
- Real user testing by the developer's father (Section 8).

### 11.3 Honest Boundaries

No accuracy percentages, user counts or clinical claims are reported — the dataset for such measurements does not exist. The distinction between automated deterministic tests and live integration testing is maintained throughout; nothing above is asserted as automated unless it runs in `tests/`.

---

## 12. Privacy, Responsible AI and Medical Safety

- **User-specific health records** — every record row is scoped to the authenticated user; Supabase row-level security is enabled on `profiles`, `health_records`, `nutrition_targets`, `medications`, `medication_intakes`, `routine_activities` and related tables.
- **Server-side API credentials** — ILMU API keys live only in Edge Function secrets (`ILMU_API_KEY`, `ILMU_API_KEY2`, `USDA_API_KEY`); the browser holds only the public Supabase publishable key. Photos are processed in memory by the functions and never stored.
- **User confirmation of medical readings** — AI-extracted device readings and lipid panels always pass through an editable confirmation form; nothing medical is saved unreviewed.
- **Estimates, not measurements** — all nutritional values are labelled as estimates derived from reference data; the UI repeats this wherever nutrition appears.
- **Incomplete information stays incomplete** — missing nutrients display as "Unavailable"; unreadable label or report values return `null` and are never guessed.
- **No fabricated medical measurements** — the app never generates a plausible-looking reading; it only stores what the user confirmed.
- **No diagnosis or treatment** — the app communicates nutritional references and organises records; it does not diagnose, predict conditions, or recommend treatment. Summaries and reports carry this disclaimer in the UI itself.
- **Consent for real-user evidence** — real-user testing is documented with consent and without exposing identity or health values (Section 8).

> **Medical disclaimer:** Sihatkah is a personal record-keeping and nutrition-awareness tool. It is not a medical device and does not provide medical advice, diagnosis or treatment. Always consult qualified healthcare professionals about your health and before making changes to your diet, medication or lifestyle.

---

## 13. Honest Limitations

| Limitation | How Sihatkah manages it |
|---|---|
| A photo cannot determine exact portion weight | Portion is an explicit user control; photo-derived weight is labelled an estimate, and entering a known weight is encouraged |
| Hidden ingredients (oil, sauces, seasonings) may be missed | AI clarification questions surface them as choices; user answers adjust the calculation |
| Nutrition databases may lack specific Malaysian products | Multiple fallbacks (barcode → name search → references → AI label scan); honest "not found" states |
| Free sugar data is often unavailable | Tracked separately and shown as "Unavailable" with its target rather than estimated silently |
| AI extraction can misread images and documents | Structured review-and-confirm step before any medical value is saved; unreadable values are never guessed |
| External API availability and free-tier limits | Reference caching reduces repeat lookups; graceful error states; multiple reference sources |
| Not a substitute for healthcare professionals | Stated throughout the UI, in reports, and in this README |

---

## 14. Installation and Deployment

<details>
<summary><strong>Local development setup</strong> (click to expand)</summary>

```bash
# 1. Clone
git clone https://github.com/YinLe123456/Sihatkah-ILMUcode.git
cd Sihatkah-ILMUcode

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
#   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
#   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
# (without .env, the app runs in local demo mode — see Technical Architecture)

# 4. Run
npm run dev            # local dev server
npm run build          # production build (tsc -b && vite build)
npm run preview        # preview the production build
```

**Supabase configuration**

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the migrations in order: `supabase/migrations/0001_init.sql` … `0010_cholesterol_category.sql` (via the Supabase CLI or SQL editor). The schema includes the `handle_new_user()` trigger that provisions a profile for every new account.
3. Deploy the Edge Functions:

```bash
supabase functions deploy analyse-food
supabase functions deploy analyse-device
supabase functions deploy analyse-lipid-report
supabase functions deploy generate-health-summary
supabase functions deploy transcribe-record
```

4. Set the function secrets (never commit these):

```bash
supabase secrets set ILMU_API_KEY=... ILMU_API_KEY2=... USDA_API_KEY=...
```

**Automated tests**

```bash
npm run test:nutrition
npm run test:products
```

**Production hosting** — the site builds to `dist/` with a `VITE_PAGES_BASE`-aware base path; the GitHub Pages deployment is served from the repository root, and `vercel.json`/`netlify.toml` are included for Vercel/Netlify deployment (set the two `VITE_SUPABASE_*` env vars in the hosting dashboard).

> ⚠️ Never commit `.env`, service-role keys or ILMU API keys. This repository intentionally contains only public configuration values.

</details>

---

## 15. Future Improvements

*Planned directions — clearly separate from implemented functionality:*

- Expand Malaysian nutrition reference coverage (more dishes, brands and hawker stalls)
- More accurate portion estimation (better edible-weight reasoning, user-calibrated portion memory)
- Improved packaged-product coverage (broader Malaysian barcode ingestion)
- Multilingual accessibility (Bahasa Melayu and Chinese interfaces)
- Additional structured real-user testing beyond the current single-user validation
- Improved long-term insights (meal–measurement correlation views, richer trend context)

---

## 16. Attribution

- **ILMUcode** — development platform used to build Sihatkah · **ILMU AI** — in-app vision and language capabilities ([api.ilmu.ai](https://api.ilmu.ai))
- **Supabase** — authentication, PostgreSQL database, row-level security and Edge Functions ([supabase.com](https://supabase.com))
- **USDA FoodData Central** — nutritional reference data ([U.S. Department of Agriculture, Agricultural Research Service](https://fdc.nal.usda.gov/))
- **Open Food Facts** — open packaged-product and barcode database ([openfoodfacts.org](https://world.openfoodfacts.org/), Open Database License)
- **Malaysian food composition references** — derived from the Malaysian Food Composition Database (MyFCD) and curated hawker-food references
- **Open-source libraries** — React, TypeScript, Vite, Tailwind CSS, React Router, Recharts, jsPDF, pdfjs-dist, mammoth, lucide-react (respective licenses apply)

---

<div align="center">

**Sihatkah** — *Know better. Live healthier.*

Built with ILMUcode for the ILMUcode: Jom Bina 2026 hackathon · © 2026 Tan Yin Le

</div>

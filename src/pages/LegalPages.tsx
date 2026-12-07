import { Link } from 'react-router-dom'
import { ChevronLeft, ShieldCheck } from 'lucide-react'
import Logo from '../components/Logo'

interface Section {
  heading: string
  body: string[]
}

const TERMS_SECTIONS: Section[] = [
  {
    heading: '1. Acceptance of these terms',
    body: [
      'By creating an account or using Sihatkah ("the Application"), you agree to these Terms of Service. If you do not agree, please do not use the Application.',
      'Sihatkah is a personal health record-keeping and nutrition-awareness tool developed for the ILMUcode: Jom Bina 2026 hackathon by Tan Yin Le ("the Developer").',
    ],
  },
  {
    heading: '2. Not a medical device or service',
    body: [
      'Sihatkah is not a medical device and does not provide medical advice, diagnosis or treatment. Nutritional values shown in the Application are estimates derived from food reference data, not laboratory measurements.',
      'AI-assisted extraction of device readings and laboratory reports is always presented for your review and confirmation; nothing is saved without your explicit confirmation. Always consult a qualified healthcare professional about your health before making changes to your diet, medication or lifestyle.',
    ],
  },
  {
    heading: '3. Your account',
    body: [
      'You are responsible for keeping your password confidential and for the accuracy of the information you record. You must be at least 18 years old to create an account.',
      'You may delete your account and all associated records at any time from Profile → Delete Account.',
    ],
  },
  {
    heading: '4. Your content and records',
    body: [
      'You retain ownership of the health information you record. You grant the Application the technical permission needed to store and display your records within your own account only.',
      'Records are visible only to you (enforced by database row-level security). The Developer does not read, sell or share your records.',
    ],
  },
  {
    heading: '5. Acceptable use',
    body: [
      'You agree not to attempt to access other users\' records, interfere with the service, upload unlawful content, or use the Application for any purpose other than personal health record-keeping.',
      'Demonstration accounts containing fictional sample data are provided for evaluation purposes and must not be presented as genuine user records.',
    ],
  },
  {
    heading: '6. Availability and limitation of liability',
    body: [
      'The Application is provided "as is" for a hackathon evaluation context. Features, availability and external data sources (food reference databases, barcode services) may change or be unavailable.',
      'To the maximum extent permitted by law, the Developer is not liable for decisions made based on estimates shown in the Application, nor for service interruptions or data loss.',
    ],
  },
  {
    heading: '7. Changes to these terms',
    body: [
      'These terms may be updated to reflect changes in the Application. Material changes will be reflected on this page.',
    ],
  },
  {
    heading: '8. Contact',
    body: ['For questions about these terms, contact the Developer through the hackathon submission page.'],
  },
]

const PRIVACY_SECTIONS: Section[] = [
  {
    heading: '1. What data is stored',
    body: [
      'Sihatkah stores the information you choose to record: your profile (name, email, age, sex, height, weight, activity level, selected health conditions and preferences), and your records — meals with estimated nutrition, blood glucose readings, blood pressure readings, cholesterol laboratory results, medication schedules and intake logs, daily routines, and short lifestyle or symptom notes.',
      'Passwords are stored only as secure hashes by Supabase Authentication. The Developer has no access to your password.',
    ],
  },
  {
    heading: '2. Photographs and AI processing',
    body: [
      'Meal, packaged-product label and medical-device photographs that you scan are processed by server-side Supabase Edge Functions. Photos are processed in memory only and are never stored in the database or file storage.',
      'Photographs may be sent to the ILMU AI vision service and, for packaged products, product data may be looked up from Open Food Facts and USDA FoodData Central. Only the photograph itself and minimal processing context are transmitted; your identity is never attached to these requests.',
    ],
  },
  {
    heading: '3. Who can see your data',
    body: [
      'Every data table is protected by Supabase row-level security scoped to your authenticated user ID — records are visible only to you. Server-side API credentials (AI provider keys, database service keys) are stored as function secrets, never in the application code.',
      'The Developer does not read, analyse, sell or share your personal health records.',
    ],
  },
  {
    heading: '4. Your controls',
    body: [
      'You can view, correct or delete any record; delete your entire account and all associated data from Profile → Delete Account; and export a copy of your records from Profile → Export My Data.',
      'AI health summaries are generated from statistics computed over your own confirmed records; AI text cannot invent measurements. AI photo-processing consent can be switched off in Profile → AI processing consent.',
    ],
  },
  {
    heading: '5. Data retention and deletion',
    body: [
      'Your records are retained until you delete them or delete your account. Account deletion removes your profile, records, targets, medication and routine data.',
      'Health reports you download are generated on your device and are outside the Developer\'s control once exported.',
    ],
  },
  {
    heading: '6. Children',
    body: ['Sihatkah is not directed at children under 18, and accounts require users to be adults.'],
  },
  {
    heading: '7. Changes and contact',
    body: [
      'This policy may be updated to reflect changes in the Application. Questions about privacy can be raised through the hackathon submission page.',
    ],
  },
]

function LegalPage({ title, intro, sections, otherPath, otherLabel }: {
  title: string
  intro: string
  sections: Section[]
  otherPath: '/terms' | '/privacy'
  otherLabel: string
}) {
  const updated = '7 December 2026'
  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-cream px-6 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
        <div className="flex items-center justify-between">
          <Link
            to="/register"
            aria-label="Back to registration"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card"
          >
            <ChevronLeft size={26} strokeWidth={2.2} aria-hidden="true" />
          </Link>
          <Logo size="sm" />
          <span className="h-12 w-12" aria-hidden="true" />
        </div>
        <div className="mt-3">
          <h1 className="text-2xl font-extrabold text-ink">{title}</h1>
          <p className="mt-1 text-xs text-ink-soft">Last updated: {updated}</p>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-6 pb-16 pt-2">
        <p className="rounded-card bg-ocean-50 p-4 text-sm leading-relaxed text-ink-soft">{intro}</p>

        {sections.map(({ heading, body }) => (
          <section key={heading} className="rounded-card bg-white p-4 shadow-card">
            <h2 className="text-base font-extrabold text-ink">{heading}</h2>
            {body.map((paragraph, i) => (
              <p key={i} className="mt-2 text-sm leading-relaxed text-ink-soft">
                {paragraph}
              </p>
            ))}
          </section>
        ))}

        <p className="flex items-start gap-2 px-1 text-sm leading-relaxed text-ink-soft">
          <ShieldCheck size={20} strokeWidth={2} className="mt-0.5 shrink-0 text-ocean-600" aria-hidden="true" />
          <span>
            Also read our{' '}
            <Link to={otherPath} className="font-bold text-ocean-600 underline-offset-4 hover:underline">
              {otherLabel}
            </Link>
            .
          </span>
        </p>
      </main>
    </div>
  )
}

/** Full Terms of Service shown from the registration consent link. */
export function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro="These terms govern your use of Sihatkah. Please read them together with our Privacy Policy — in plain language: your records belong to you, stay private to your account, and the Application never replaces professional medical advice."
      sections={TERMS_SECTIONS}
      otherPath="/privacy"
      otherLabel="Privacy Policy"
    />
  )
}

/** Full Privacy Policy shown from the registration consent link. */
export function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="This policy explains what Sihatkah stores, how photographs are processed, and who can see your data. In plain language: your records are visible only to you, photos are processed in memory and never stored, and nothing is shared without your permission."
      sections={PRIVACY_SECTIONS}
      otherPath="/terms"
      otherLabel="Terms of Service"
    />
  )
}

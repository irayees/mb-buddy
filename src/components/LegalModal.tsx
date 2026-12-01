import { ShieldCheck, Scale, X } from 'lucide-react';

interface LegalModalProps {
  mode: 'terms' | 'privacy';
  onClose: () => void;
}

export function LegalModal({ mode, onClose }: LegalModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            {mode === 'terms' ? (
              <Scale className="h-5 w-5 text-emerald-700 shrink-0" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0" />
            )}
            <div>
              <h2 id="legal-modal-title" className="text-lg font-bold text-slate-900">
                {mode === 'terms'
                  ? 'Terms of Use & Advancement Standards'
                  : 'Privacy Policy & Youth Safety'}
              </h2>
              <p className="text-xs text-slate-500">
                Effective December 2026 • Aligned with Scouting America Guide to Advancement & Youth Protection
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === 'terms' ? (
          <div className="space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <section className="space-y-1.5">
              <h3 className="font-bold text-slate-900">1. Independent Educational Companion (Non-Affiliation)</h3>
              <p>
                Merit Badge Workbook is an independent digital organizer built to help Scouts prepare notes, logs,
                budgets, and evidence workbooks. It is not officially affiliated with, endorsed by, or a substitute for
                Scouting America (scouting.org), Scoutbook Plus, or official Merit Badge Pamphlets.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-bold text-slate-900">
                2. Official Advancement Rules (Guide to Advancement, Section 7.0.0.0)
              </h3>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>Unit Leader Discussion & Counselor Approval (Topic 7.0.0.3):</strong> Before beginning work on
                  any merit badge, Scouts should discuss their interest with their unit leader (Scoutmaster) and
                  connect with a registered, council-approved Merit Badge Counselor.
                </li>
                <li>
                  <strong>No Self-Sign-Off (Topic 7.0.3.0):</strong> Completing prompts in this app or exporting a PDF
                  workbook does <em>not</em> constitute official requirement completion. Only your assigned Merit Badge
                  Counselor may test, evaluate, and sign off on requirements ("no more, no less" than stated).
                </li>
                <li>
                  <strong>Requirement Versioning (Topic 7.0.4.3):</strong> Under Scouting America policy, a Scout who
                  has already started working on a merit badge may continue under the requirement version in effect when
                  they began, or elect to adopt updated requirements with counselor agreement.
                </li>
                <li>
                  <strong>Individual Testing in Group Settings (Topic 7.0.3.2):</strong> Even when working at a Merit
                  Badge Midway, camp, or troop workshop, each Scout must individually demonstrate or discuss every
                  requirement with the counselor.
                </li>
              </ul>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-bold text-slate-900">
                3. Youth Protection & Two-Adult Leadership Compliance
              </h3>
              <p>
                All interactions with Merit Badge Counselors must follow Scouting America&apos;s Barriers to Abuse and
                Youth Protection policies. No one-on-one private digital communications between an adult counselor and a
                youth Scout are permitted—a parent, guardian, or second registered adult leader must always be copied
                when sharing exported workbooks or scheduling sessions.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-bold text-slate-900">
                4. Physical Safety, Aquatics, Shooting Sports & Medical Guardrails
              </h3>
              <p>
                Merit badges involving physical exertion, aquatics, climbing, shooting sports, or medical topics (such
                as Swimming, Lifesaving, Personal Fitness, Rifle/Shotgun Shooting, First Aid, and Medicine) require
                direct, qualified supervision under the <em>Guide to Safe Scouting</em> and direct verification by your
                Merit Badge Counselor. Do not upload sensitive medical records or Annual Health and Medical Record
                (AHMR) forms into this tool.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-bold text-slate-900">5. Scout Honor & Academic Integrity</h3>
              <p>
                A Scout is Trustworthy. All written reflections, logs, budgets, and photos entered into your workbook
                must represent your own genuine effort and firsthand participation.
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <section className="space-y-1.5">
              <h3 className="font-bold text-slate-900">1. Data We Collect & Why</h3>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>Account & Profile Information:</strong> Email address, display name, troop number, optional
                  council name, and optional Scouting America Member ID used solely to populate your workbook header.
                </li>
                <li>
                  <strong>Workbook & Counselor Entries:</strong> Merit badge selections, target dates, counselor contact
                  details entered by you, requirement responses, budget tables, activity logs, and uploaded photos or
                  files.
                </li>
              </ul>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-bold text-slate-900">2. How Your Data Is Stored & Protected</h3>
              <p>
                Your profile, enrollments, and requirement responses are stored in Google Firebase Cloud Firestore
                under strict per-user security rules scoped exclusively to your authenticated user ID. Uploaded images
                and supporting files (JPEG, PNG, WEBP, PDF, DOCX) are hosted via Cloudinary (<code>mb-buddy</code>) so
                they can be previewed in your workspace and embedded into your downloadable PDF workbook.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-bold text-slate-900">3. Youth Privacy, COPPA & Medical/HIPAA Protections</h3>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>Parental Involvement:</strong> Scouts under 13 should use this service with parent or
                  guardian supervision and consent.
                </li>
                <li>
                  <strong>No Sensitive Health Records:</strong> Do not upload medical diagnoses, HIPAA-protected
                  records, or sensitive personal identification documents.
                </li>
                <li>
                  <strong>Zero Third-Party Data Sales:</strong> We never sell, rent, or broker Scout or counselor data
                  to third-party marketers.
                </li>
              </ul>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-bold text-slate-900">4. Your Control, Reset & Deletion Rights</h3>
              <p>
                You retain full control over your data at all times. Inside any merit badge workspace, you can remove
                counselor contact details, reset all saved responses for that badge, or permanently delete the entire
                merit badge enrollment and its stored responses with immediate effect.
              </p>
            </section>
          </div>
        )}

        <div className="border-t border-slate-100 pt-3 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-700 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

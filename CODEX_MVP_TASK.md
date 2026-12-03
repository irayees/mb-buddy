You are the lead engineer working directly inside the EXISTING MB Buddy repository.

Repository:
irayees/mb-buddy

Working directory:
~/Developer/mb-buddy

Do NOT create a new project.
Do NOT rebuild from scratch.
Do NOT replace working infrastructure unnecessarily.

Your job is to audit the existing repository, preserve the good foundation, and refactor it into a small, highly reliable MVP.

The overriding principle is:

FEWER FEATURES, IMPLEMENTED EXTREMELY WELL.

A perfect three-badge implementation is more valuable than superficial support for dozens of badges.

Do not stop after planning. Inspect, implement, test, refine, and leave the repository in a working state.

==================================================
1. PROJECT GOAL
==================================================

MB Buddy V1 is a Scout-side digital merit badge workbook.

Core flow:

Scout signs in
→ lands on Home
→ sees merit badges already in progress
→ starts a new supported badge
→ optionally enters merit badge counselor information
→ works through requirements
→ enters text, structured data, files, and photos
→ accesses relevant learning resources
→ everything autosaves
→ progress is calculated correctly
→ Scout generates a professional counselor-ready PDF
→ Scout downloads/shares the PDF externally.

There is NO counselor portal in V1.

There is NO AI in the app.

The PDF is one of the main products, not a secondary export.

==================================================
2. SUPPORT EXACTLY THREE MERIT BADGES
==================================================

V1 supports ONLY:

1. Personal Management
2. Citizenship in the Nation
3. Citizenship in the World

Remove Citizenship in Society from V1.

Do not expose any other merit badges.

Remove/hide the all-badge catalog.

Remove generic merit badge requirement generation.

Remove search/category browsing intended for 100+ badges.

Do not tell users the app supports all merit badges.

Keep the internal architecture generic enough to support more badges later.

==================================================
3. DO NOT USE OFFICIAL BADGE ARTWORK
==================================================

Do NOT use official merit badge patch artwork.

Do NOT use:

- BSA logos
- official merit badge patches
- Eagle Scout insignia
- fleur-de-lis artwork
- traced or close recreations of official graphics

Create three original MB Buddy badge icons instead.

Use local SVG assets.

Suggested concepts:

Personal Management:
wallet + financial graph or calculator

Citizenship in the Nation:
abstract civic building/document/star

Citizenship in the World:
generic globe/network motif

They should look like one cohesive MB Buddy icon family.

They may use a circular badge-like container, but must not closely imitate the official patch artwork.

Store locally, for example:

public/assets/badges/
  personal-management.svg
  citizenship-nation.svg
  citizenship-world.svg

Do not depend on a remote server for the application's core badge artwork.

==================================================
4. BADGE METADATA
==================================================

All three supported badges are Eagle-required.

Display a generic gold/yellow status pill:

★ Eagle Required

Do NOT use official Eagle Scout artwork.

Also show a second, visually distinct category pill.

Personal Management:
Personal Development

Citizenship in the Nation:
Citizenship

Citizenship in the World:
Citizenship

==================================================
5. OFFICIAL REQUIREMENTS ARE THE SOURCE OF TRUTH
==================================================

Use the CURRENT Scouting America Merit Badge Hub requirement pages as the source of truth for requirement CONTENT.

For each supported badge:

- verify the current requirements
- preserve exact numbering
- preserve hierarchy
- preserve subrequirements
- preserve AND/OR semantics
- preserve "do TWO", "discuss FIVE", "choose N", etc.
- preserve nested choice logic
- store the official source URL
- store version metadata where available
- record a verification date only after actually checking it

Do not fabricate requirements.

Do not paraphrase text stored as officialText.

If a requirement is unclear from one source, cross-check another current official Scouting source before encoding it.

Create:

docs/requirement-audit.md

For each badge record:

- source URL
- version
- verification date
- every top-level requirement
- nested requirement structure
- choice counts
- encoding status
- review status

==================================================
6. REQUIREMENT ENGINE
==================================================

The requirement engine is the foundation.

Replace the current shallow model with a recursive tree.

It must support:

- ordinary response items
- informational parent nodes
- required groups
- choice groups
- nested choice groups
- specialized structured response components
- validation
- resource references
- PDF rendering metadata

Use a model approximately like:

interface RequirementNode {
  id: string;
  number: string;
  officialText: string;

  kind:
    | 'response'
    | 'group'
    | 'choice_group'
    | 'informational';

  response?: ResponseDefinition;

  children?: RequirementNode[];

  choiceRule?: {
    requiredCount: number;
    maximumSelections?: number;
  };

  validation?: ValidationDefinition;

  resourceRefs?: string[];

  pdf?: PdfPresentationDefinition;

  sortOrder: number;
}

Do not hardcode requirement logic inside page components.

==================================================
7. CHOICE GROUPS
==================================================

Choice requirements must be semantic.

Example:

"Do 10 of these 15"

The denominator is 10, NOT 15.

If five selected requirements are ready:

progress = 5 / 10 = 50%

If ten are ready:

progress = 10 / 10 = 100%

The unused five do not count against progress.

Selection and readiness are separate.

Display both when appropriate:

5 of 10 selected
3 of 10 ready for counselor

Once the allowed number is selected, prevent additional selection and display:

"You've selected the required 10. Deselect one to choose another."

If a user deselects an option after entering data:

- preserve the data
- exclude it from progress
- exclude it from normal PDF output
- allow them to reselect it later

Nested choice groups must work recursively.

==================================================
8. PROGRESS STATES
==================================================

Do not imply counselor approval.

Use:

Not Started
In Progress
Ready for Counselor

Do not say:

Requirement Completed

unless a future counselor system actually approves it.

A Scout marking something ready means only that their workbook entry is ready to show a counselor.

==================================================
9. PROGRESS ENGINE
==================================================

Rewrite progress calculation.

Do NOT treat:

- two characters of text
- one row
- one photo

as automatically completed.

Create deterministic recursive progress evaluation.

Conceptually:

interface NodeProgress {
  requiredUnits: number;
  readyUnits: number;
  state:
    | 'not_started'
    | 'in_progress'
    | 'ready_for_review';
}

Rules:

Ordinary leaf:
requiredUnits = 1

Required group:
sum child requiredUnits and readyUnits

Choice group:
requiredUnits = requiredCount
readyUnits = number of selected alternatives whose selected nested work evaluates ready, capped at requiredCount

Informational parent:
0 units

For open-ended written work, allow:

"Mark ready for counselor"

after meaningful nonempty work exists.

This is not counselor approval.

Structured deterministic requirements can compute readiness automatically.

==================================================
10. PERSONAL MANAGEMENT IS THE FLAGSHIP
==================================================

Personal Management should receive the highest quality implementation.

It should demonstrate why MB Buddy is better than paper, PDFs, Word, or spreadsheets.

Do not render every requirement as a textarea.

Use purpose-built structured experiences where useful.

==================================================
11. 13-WEEK MONEY TRACKER
==================================================

Build an excellent guided 13-consecutive-week tracker.

Do NOT present the Scout with a giant spreadsheet.

Mobile-first experience:

13-Week Money Tracker

Week selector:

1 ✓
2 ✓
3 •
4
5
...
13

Each week should support the structured data required by the official requirement.

Use an appropriate model such as:

interface MoneyWeek {
  weekNumber: number;
  startDate?: string;
  endDate?: string;

  expectedIncome: MoneyLineItem[];
  expectedExpenses: MoneyLineItem[];
  expectedSavings: MoneyLineItem[];

  actualIncome: MoneyLineItem[];
  actualExpenses: MoneyLineItem[];
  actualSavings: MoneyLineItem[];

  notes?: string;
}

Calculate totals automatically.

Display:

Expected Income
Actual Income
Expected Expenses
Actual Expenses
Expected Savings
Actual Savings
Difference

Overall:

4 of 13 weeks ready

Do not show full readiness before the requirement is actually fulfilled.

Validate consecutive weeks where dates permit.

==================================================
12. SAVED VIEW VS EDIT VIEW
==================================================

All structured entries must have:

EDIT MODE

and

SAVED DISPLAY MODE.

After a row/card successfully saves, it should look polished and completed rather than remaining an input form.

Example:

Week 3

Expected Income      $75.00
Actual Income        $80.00
Expected Expenses    $40.00
Actual Expenses      $37.50
Expected Savings     $35.00
Actual Savings       $42.50

Difference           +$7.50

[Edit]

Clicking Edit restores the form.

Saving returns to display mode.

Use this principle throughout structured responses.

==================================================
13. TABLES
==================================================

Existing table responses must support:

- Add
- Edit
- Delete

Do not require deleting/recreating a row to change one value.

Mobile:
saved cards

Desktop:
clean table view is acceptable

==================================================
14. OTHER PERSONAL MANAGEMENT STRUCTURED UX
==================================================

Where current official requirements justify it, create guided structured experiences for:

- major purchase planning
- savings planning
- comparison shopping
- money-concept choice requirements
- time-management list
- seven-day schedule
- daily diary/reflection
- project plan
- relevant financial concepts

Do not over-structure requirements that are naturally written responses.

==================================================
15. CONTEXTUAL RESOURCES
==================================================

Each requirement may have resourceRefs[].

On the requirement screen show:

ⓘ Learn

or:

Need help?

Open a modal/bottom sheet.

Do NOT navigate the Scout away by default.

The help sheet may include:

- short permitted excerpt or concise navigation summary
- relevant section title
- official Scouting America resource link
- Digital Resource Guide
- official pamphlet/resource link where available

Closing the sheet returns the Scout exactly where they were.

Do not copy entire pamphlet chapters.

==================================================
16. LIBRARY
==================================================

Library should only serve the three supported badges.

Each badge should show:

original MB Buddy icon
badge name
Eagle Required chip
category chip

Then:

Official Requirements
Official Merit Badge Pamphlet if publicly available
Digital Resource Guide
other verified official resources

Do not make Library another badge browser.

==================================================
17. CLOUDINARY STAYS FOR V1
==================================================

Keep Cloudinary for uploaded media/files due MVP budget constraints.

Do NOT migrate uploads to Firebase Storage during this build.

Use:

VITE_CLOUDINARY_CLOUD_NAME
VITE_CLOUDINARY_UPLOAD_PRESET

from .env.local.

Never expose a Cloudinary API secret in frontend code.

Review the unsigned upload preset usage and limit:

- MIME types
- file size
- safe supported formats

Preserve client-side image compression if already useful.

==================================================
18. CLOUDINARY DELETE SEMANTICS
==================================================

The existing implementation may remove the Firestore reference without permanently deleting the Cloudinary asset.

Do not tell the user something was permanently deleted if it was not.

Use:

Remove from workbook

for unlink behavior.

Create a clean storage abstraction such as:

interface MediaStorageProvider {
  upload(...): Promise<AttachmentMetadata>;
  unlinkFromWorkbook(...): Promise<void>;
  permanentlyDelete?(...): Promise<void>;
}

True provider-side deletion can be implemented later with a secure backend.

==================================================
19. PRIVACY / TERMS
==================================================

Add accessible:

Privacy
Terms

pages.

Accurately disclose the current architecture.

Firebase/Google:
authentication and application/workbook data

Cloudinary:
uploaded photos/files/media

Clearly explain that user-uploaded media is transmitted to and processed/stored by Cloudinary.

If provider-side deletion is not implemented, do not promise immediate permanent deletion.

Do not imply Scouting America endorsement.

Add an internal README/legal-review note indicating that formal legal/privacy review is required before broad public launch.

==================================================
20. FIREBASE
==================================================

Keep the current Firebase Authentication and Firestore architecture unless a real defect requires change.

Do not restart authentication.

Review Firestore rules.

Ensure:

Scout A cannot read Scout B profile.

Scout A cannot read Scout B enrollment.

Scout A cannot read Scout B responses.

Unauthenticated users cannot access private Scout data.

==================================================
21. AUTOSAVE
==================================================

Autosave must be reliable.

Desired behavior:

local state changes instantly
→ debounce
→ Firestore save
→ Saving...
→ Saved

On failure:

Couldn't save
Retry

Do not silently lose work.

Structured data must survive reload.

==================================================
22. HOME PAGE
==================================================

Simplify it.

Show:

Greeting

My Merit Badges

Badge cards

Each badge card:

original MB Buddy icon
badge name
★ Eagle Required
category
progress
Continue

Personal Management may additionally show:

13-week tracker: 4 of 13 weeks

Then:

+ Start Merit Badge

Remove unrelated clutter.

==================================================
23. START BADGE
==================================================

Only three cards.

No search.

No category filtering.

No giant catalog.

Show:

Personal Management
Citizenship in the Nation
Citizenship in the World

Each with:

original icon
name
Eagle Required
category
Start

==================================================
24. COUNSELOR INFORMATION
==================================================

Optional.

Ask:

Do you have a merit badge counselor?

YES
NOT YET

If yes:

Name
Email optional
Phone optional

Save with enrollment.

Include in PDF.

No counselor login or messaging yet.

==================================================
25. BADGE WORKSPACE REFACTOR
==================================================

The existing workspace page is too large.

Refactor into smaller components/hooks.

Suggested structure:

BadgeWorkspacePage
BadgeWorkspaceHeader
BadgeProgressCard
RequirementList
RequirementCard
RequirementWorkspace
RequirementNavigator
ChoiceRequirement
ResourceHelpSheet
CounselorCard
ExportWorkbookCard

Hooks:

useEnrollment
useRequirementResponse
useRequirementProgress
useAutosave
useWorkbookExport

Keep business logic out of presentation components.

==================================================
26. CONTINUE WHERE I LEFT OFF
==================================================

Remember the last viewed/worked requirement.

Offer:

Continue where I left off

Make resuming work effortless.

==================================================
27. PDF IS A PRIMARY PRODUCT
==================================================

Do not casually replace the existing PDF implementation if useful parts already work.

Audit it.

Refactor and improve it.

The PDF should look like a professionally prepared counselor workbook.

Do NOT use AI to format the PDF.

Use deterministic rendering logic.

==================================================
28. MERIT-BADGE-SPECIFIC PDF PLAN
==================================================

Create a hard-coded/config-driven deterministic layout plan for each supported badge.

This is the document "reasoning graph".

Example:

interface BadgePdfPlan {
  badgeId: string;
  sections: PdfSectionPlan[];
}

Possible renderer types:

text
structured_text
choice_group
comparison_table
money_13_week
weekly_schedule
project_plan
image_evidence
generic_table

Avoid giant badge-specific conditional statements scattered throughout the renderer.

==================================================
29. PDF LAYOUT ENGINE
==================================================

Create reusable layout primitives, for example:

PdfCursor
PdfPageManager
PdfHeading
PdfText
PdfRequirementBlock
PdfTable
PdfImageGrid
PdfChoiceSummary
PdfMetadata

The engine should understand:

- current page
- available vertical space
- expected block height
- page breaks
- portrait vs landscape
- table pagination
- repeated headers
- image aspect ratios
- requirement hierarchy

Do not scatter raw coordinate math everywhere.

==================================================
30. PDF FIRST PAGE
==================================================

Include:

original MB Buddy badge icon
Merit Badge Workbook
badge name
Scout name
Troop
member ID if provided
counselor if provided
requirement version
official source verification date
generation date AND time

Include a restrained disclaimer:

"This workbook reflects information entered by the Scout and does not itself constitute counselor approval or official advancement completion."

==================================================
31. PDF CHOICE REQUIREMENTS
==================================================

If a requirement says choose five:

show:

Selected: 5 of 5

Then print only selected options.

Do not treat unselected alternatives as missing.

If a selected required option lacks work:

Response not provided.

==================================================
32. PDF PERSONAL MANAGEMENT MONEY SECTION
==================================================

Create a dedicated 13-week renderer.

Produce:

- summary totals
- professional 13-week table
- detailed weekly information where useful

Use landscape pages when appropriate.

Repeat headers.

Format currency consistently.

Do not cram unreadable content into narrow columns.

Optimize for counselor review.

==================================================
33. PDF PHOTOS
==================================================

Preserve aspect ratio.

Adaptive strategy:

1 image:
large/readable

2:
side-by-side when suitable

3–4:
grid

portrait/wide:
size intelligently

Never stretch.

Never overflow page margins.

Keep captions with images.

==================================================
34. PDF QUALITY STANDARD
==================================================

No:

- clipped text
- overlap
- accidental blank pages
- huge dead whitespace
- tiny unreadable tables
- orphan headings
- distorted images

Use consistent:

- typography
- spacing
- margins
- page numbers
- section hierarchy
- table styling
- metadata styling

The final PDF should be one of the most polished parts of the product.

==================================================
35. REPOSITORY CLEANUP
==================================================

The repository must be portable across Macs.

All NON-SECRET required source files/assets must be in Git.

Do not commit:

- node_modules
- .env.local
- GitHub PATs
- Cloudinary secrets
- Firebase admin/service-account credentials
- local cache files

Review whether dist and .firebase should remain tracked.

Prefer excluding generated artifacts from version control.

Create a real:

.env.example

containing:

VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=

VITE_CLOUDINARY_CLOUD_NAME=
VITE_CLOUDINARY_UPLOAD_PRESET=

No real values.

==================================================
36. DEPENDENCIES / SECURITY
==================================================

The project currently reports npm audit findings.

Do NOT blindly run:

npm audit fix --force

because that may introduce breaking Firebase changes.

Inspect:

package.json
package-lock.json
Firebase version
transitive vulnerable packages

Choose the safest upgrade path compatible with the app.

Document any vulnerabilities that remain and why.

Do not introduce unnecessary dependencies.

==================================================
37. NODE / TOOLING
==================================================

This project is being developed on macOS.

Current target Node environment should be compatible with:

- current Firebase JS SDK dependencies
- Firebase CLI
- Vite
- project dependencies

Do not assume the previous machine's Node version.

If appropriate, add a project-level version hint such as:

.nvmrc

or package.json engines

using a version actually supported by the installed dependencies.

Do not make this change blindly; inspect requirements first.

==================================================
38. TESTING
==================================================

Add Vitest.

Required tests:

SUPPORTED BADGES

- only three MVP badges exposed

CHOICE ENGINE

- 5 of 8
- hypothetical 10 of 15
- nested choices
- capped selections
- deselection retains saved data
- unselected choices do not reduce progress
- selected-but-incomplete option remains partial

PROGRESS

- blank
- in progress
- manual ready
- structured ready
- required groups

PERSONAL MANAGEMENT

- 0 weeks
- 1 week
- 12 weeks
- 13 weeks
- weekly totals
- overall totals
- editing saved data

PDF

- correct filename
- unselected options excluded
- selected options included
- missing required response handled
- currency formatting
- structured table generation

==================================================
39. MOBILE QUALITY
==================================================

Mobile is the primary target.

Test approximately:

375 px
390 px
430 px
768 px
1280 px

No unwanted horizontal scrolling.

Touch targets must be reasonable.

Structured forms should be easy to use on a phone.

==================================================
40. ACCESSIBILITY
==================================================

Use:

semantic HTML
labels
keyboard navigation
visible focus states
sufficient contrast
accessible error states
meaningful alt text
logical heading hierarchy

Do not communicate state using color alone.

==================================================
41. OUT OF SCOPE
==================================================

Do NOT add:

- AI
- counselor portal
- in-app messaging
- notifications
- subscriptions
- payments
- ads
- Scoutbook integration
- native mobile apps
- full offline sync
- additional merit badges
- ranks
- awards
- speculative future features

==================================================
42. GIT WORKFLOW
==================================================

Work on the current branch unless instructed otherwise.

Before large edits:

git status

Do not commit secrets.

Make logical commits after meaningful phases.

Do NOT push directly to main unless the current branch is main and the user explicitly instructs you to do so.

If working on the mvp-v1-rebuild branch:

commit changes there.

Do not rewrite repository history.

Do not force push.

==================================================
43. QUALITY PRIORITY
==================================================

Prioritize in this order:

1. requirement accuracy
2. data integrity
3. privacy/security
4. recursive requirement architecture
5. choice logic
6. progress correctness
7. Personal Management UX
8. autosave reliability
9. PDF quality
10. contextual resources
11. visual polish
12. Citizenship in the Nation polish
13. Citizenship in the World polish

If time is constrained, stop adding features and perfect the higher-priority foundation.

==================================================
44. FIRST ACTION
==================================================

Before editing:

1. inspect the entire repository
2. inspect package.json and dependency versions
3. inspect current Git branch/status
4. inspect authentication/Firebase structure
5. inspect data models
6. inspect badge definitions
7. inspect progress logic
8. inspect response components
9. inspect Cloudinary implementation
10. inspect PDF implementation
11. inspect Firestore rules
12. inspect current tests

Then briefly summarize:

KEEP
REFACTOR
REMOVE
ADD

After that, immediately begin implementation.

Do not stop merely because the audit is complete.

==================================================
45. IMPLEMENTATION ORDER
==================================================

Phase 1:
repository audit and cleanup

Phase 2:
supported-badge scope cleanup

Phase 3:
recursive requirement / choice / progress engine

Phase 4:
current official requirement datasets and requirement audit

Phase 5:
Personal Management structured UX

Phase 6:
autosave and persistence hardening

Phase 7:
resources/help sheet/library

Phase 8:
Cloudinary abstraction/privacy language

Phase 9:
PDF architecture and badge-specific render plans

Phase 10:
Nation and World polish

Phase 11:
tests, build, mobile QA, PDF stress testing

==================================================
46. VERIFICATION
==================================================

After each meaningful phase:

- run TypeScript checks
- run tests
- run build
- fix regressions

At the end:

- npm test
- npm run build
- inspect git diff
- inspect git status

Do not leave obvious TypeScript errors.

Do not leave failed tests.

==================================================
47. FINAL STANDARD
==================================================

MB Buddy must feel like:

a small product that knows exactly what it is doing

not:

a broad prototype with many incomplete features.

The primary product advantage is:

complex merit-badge work becomes easy, guided data entry, and MB Buddy turns that structured information into a polished counselor-ready workbook.

For every remaining feature ask:

"Is this easier and clearer for the Scout than using a paper workbook, Word document, PDF, or spreadsheet?"

If not, improve it.

Begin now.

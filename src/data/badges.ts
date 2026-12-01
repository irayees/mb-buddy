import {
  BadgeDefinition,
  RequirementDefinition,
  SubRequirementDefinition,
} from '../types/badge';

export interface BadgeSeed {
  slug: string;
  name: string;
  category: string;
  isEagleRequired?: boolean;
  eagleOptionGroup?: string;
  safetyNotice?: string;
  description: string;
  customRequirements?: RequirementDefinition[];
}

export const BADGE_CATEGORIES = [
  'All',
  'Eagle Required',
  'Outdoor & Aquatics',
  'STEM & Digital',
  'Citizenship & Leadership',
  'Nature & Conservation',
  'Health & Safety',
  'Trades & Skilled Crafts',
  'Arts, Hobbies & Sports',
  'Business & Careers',
] as const;

function officialUrl(slug: string): string {
  return `https://www.scouting.org/merit-badges/${slug}/`;
}

function buildStandardRequirements(seed: BadgeSeed): RequirementDefinition[] {
  const url = officialUrl(seed.slug);
  const resId = `${seed.slug}-official`;

  return [
    {
      id: `${seed.slug}-1`,
      badgeId: seed.slug,
      version: '2026',
      number: '1',
      title: 'Safety, Preparation & Official Guidelines',
      officialText: `Review the official ${seed.name} merit badge requirements on Scouting.org, identify key safety practices, hazards, and protective equipment relevant to ${seed.name}, and discuss your preparation plan with your counselor.`,
      responseType: 'long_text',
      helperPrompt: `Summarize key safety rules, preparation steps, and official guidelines from scouting.org/merit-badges/${seed.slug}/...`,
      resourceRefs: [
        {
          resourceId: resId,
          section: 'Requirement 1 — Safety & Preparation',
          note: `Official ${seed.name} safety guidelines and requirement checklist on Scouting.org`,
          url,
        },
      ],
      sortOrder: 1,
    },
    {
      id: `${seed.slug}-2`,
      badgeId: seed.slug,
      version: '2026',
      number: '2',
      title: 'Core Concepts, Terminology & Fundamentals',
      officialText: `Explain the foundational principles, terminology, tools, and standards covered in the ${seed.name} merit badge pamphlet and official Scouting.org resource guide.`,
      responseType: 'multi_part',
      subRequirements: [
        {
          id: `${seed.slug}-2a`,
          number: '2a',
          title: 'Key Terms & Principles',
          officialText: `Define the core terms, principles, and background concepts for ${seed.name}.`,
          responseType: 'long_text',
          helperPrompt: 'List and explain the core concepts in your own words...',
        },
        {
          id: `${seed.slug}-2b`,
          number: '2b',
          title: 'Tools, Equipment & Standards',
          officialText: `Describe the primary tools, materials, regulations, or best practices used in ${seed.name}.`,
          responseType: 'long_text',
          helperPrompt: 'Describe tools, rules, or standards you studied...',
        },
      ],
      resourceRefs: [
        {
          resourceId: resId,
          section: 'Requirement 2 — Core Concepts & Pamphlet Reference',
          note: `Reference links and topic breakdown on Scouting.org for ${seed.name}`,
          url,
        },
      ],
      sortOrder: 2,
    },
    {
      id: `${seed.slug}-3`,
      badgeId: seed.slug,
      version: '2026',
      number: '3',
      title: 'Hands-On Activity, Observation & Project Log',
      officialText: `Complete the hands-on demonstration, fieldwork, project build, or observation log required for ${seed.name} and record dates, observations, and outcomes below.`,
      responseType: 'activity_log',
      fields: [
        { key: 'date', label: 'Date', type: 'date' },
        { key: 'activity', label: 'Activity / Step Completed', type: 'text', placeholder: 'Describe session or task' },
        { key: 'observations', label: 'Observations / Results', type: 'text', placeholder: 'What did you measure, build, or learn?' },
      ],
      resourceRefs: [
        {
          resourceId: resId,
          section: 'Requirement 3 — Practical Application & Activity Log',
          note: `Activity instructions and approved resources on Scouting.org`,
          url,
        },
      ],
      sortOrder: 3,
    },
    {
      id: `${seed.slug}-4`,
      badgeId: seed.slug,
      version: '2026',
      number: '4',
      title: 'Evidence Photos, Diagrams, or Supporting Files',
      officialText: `Upload clear photographs, sketches, charts, or supporting documents demonstrating your completed work, project steps, or field observations for ${seed.name}.`,
      responseType: 'multi_photo',
      resourceRefs: [
        {
          resourceId: resId,
          section: 'Requirement 4 — Visual Documentation & Worksheets',
          note: `Official worksheets and visual examples on Scouting.org`,
          url,
        },
      ],
      sortOrder: 4,
    },
    {
      id: `${seed.slug}-5`,
      badgeId: seed.slug,
      version: '2026',
      number: '5',
      title: 'Career Opportunities & Education Pathways',
      officialText: `Identify three career opportunities related to ${seed.name}. Pick one and explain the education, training, certifications, and day-to-day responsibilities required for that profession.`,
      responseType: 'long_text',
      helperPrompt: 'List 3 careers, then detail education, training, and why one interests you...',
      resourceRefs: [
        {
          resourceId: resId,
          section: 'Requirement 5 — Career Exploration',
          note: `Career exploration links listed on Scouting.org for ${seed.name}`,
          url,
        },
      ],
      sortOrder: 5,
    },
    {
      id: `${seed.slug}-6`,
      badgeId: seed.slug,
      version: '2026',
      number: '6',
      title: 'Counselor Discussion & Readiness Check',
      officialText: `Review all official ${seed.name} requirements on Scouting.org with your registered Merit Badge Counselor and confirm you are ready for individual testing and sign-off.`,
      responseType: 'acknowledgement',
      resourceRefs: [
        {
          resourceId: resId,
          section: 'Full Official Requirement Checklist',
          note: `Verify every sub-requirement directly against Scouting.org`,
          url,
        },
      ],
      sortOrder: 6,
    },
  ];
}

function sub(
  id: string,
  number: string,
  title: string,
  officialText: string,
  responseType: Exclude<SubRequirementDefinition['responseType'], 'multi_part'>,
  helperPrompt?: string,
  fields?: SubRequirementDefinition['fields']
): SubRequirementDefinition {
  return { id, number, title, officialText, responseType, helperPrompt, fields };
}

const PERSONAL_MANAGEMENT_REQS: RequirementDefinition[] = [
  {
    id: 'pm-1',
    badgeId: 'personal-management',
    version: '2026',
    number: '1',
    title: 'Major Family Purchase Comparison',
    officialText:
      'Choose an item that your family might want to purchase that is considered a major expense. Discuss the purchase with your parents/counselor, research at least three alternatives, compare quality, warranty, and price, and explain your final choice.',
    responseType: 'multi_part',
    subRequirements: [
      sub(
        'pm-1a',
        '1a',
        'Selected Item & Family Discussion',
        'Describe the major expense item selected and summarize your discussion with your parents and counselor.',
        'long_text',
        'Item name, purpose, and budget criteria discussed with family...'
      ),
      sub(
        'pm-1b',
        '1b',
        'Comparison Shopping Table',
        'Compare at least three brands/models across price, features, and warranty.',
        'table',
        undefined,
        [
          { key: 'option', label: 'Brand / Model & Store', type: 'text', placeholder: 'e.g., SummitPro 2P' },
          { key: 'price', label: 'Price ($)', type: 'currency' },
          { key: 'warranty', label: 'Warranty & Features', type: 'text', placeholder: 'Warranty, durability, reviews' },
        ]
      ),
      sub(
        'pm-1c',
        '1c',
        'Final Recommendation & Rationale',
        'Explain which option gives the best value and whether buying now or waiting is wiser.',
        'long_text',
        'Explain your final recommendation...'
      ),
    ],
    resourceRefs: [
      {
        resourceId: 'personal-management-official',
        section: 'Requirement 1 — Consumer Comparison & Research',
        note: 'Official Personal Management consumer guides on Scouting.org',
        url: officialUrl('personal-management'),
      },
    ],
    sortOrder: 1,
  },
  {
    id: 'pm-2',
    badgeId: 'personal-management',
    version: '2026',
    number: '2',
    title: '13-Week Personal Budget & Income/Expense Tracker',
    officialText:
      'Prepare a budget reflecting your expected income, expenses, and savings for 13 consecutive weeks, track actual income and expenses, and compare planned vs. actual amounts.',
    responseType: 'multi_part',
    subRequirements: [
      sub(
        'pm-2a',
        '2a',
        '13-Week Planned vs. Actual Budget Log',
        'Log your income, savings, and expense entries across the 13-week tracking period.',
        'budget'
      ),
      sub(
        'pm-2b',
        '2b',
        '13-Week Budget Review & Lessons Learned',
        'Compare your planned budget against actual spending and explain adjustments you made.',
        'long_text',
        'Summarize variances between planned and actual income/expenses...'
      ),
    ],
    resourceRefs: [
      {
        resourceId: 'personal-management-official',
        section: 'Requirement 2 — 13-Week Budget Worksheet',
        note: 'Official Personal Management budgeting resources on Scouting.org',
        url: officialUrl('personal-management'),
      },
    ],
    sortOrder: 2,
  },
  {
    id: 'pm-3',
    badgeId: 'personal-management',
    version: '2026',
    number: '3',
    title: 'Emotions, Advertising & Money Habits',
    officialText:
      'Discuss with your counselor how emotions, peer pressure, impulse buying, advertising, and charitable giving affect personal financial decisions.',
    responseType: 'long_text',
    helperPrompt: 'Summarize your insights on emotional spending, advertising tactics, and charitable giving...',
    resourceRefs: [
      {
        resourceId: 'personal-management-official',
        section: 'Requirement 3 — Financial Psychology & Advertising',
        url: officialUrl('personal-management'),
      },
    ],
    sortOrder: 3,
  },
  {
    id: 'pm-4',
    badgeId: 'personal-management',
    version: '2026',
    number: '4',
    title: 'Saving vs. Investing & Risk',
    officialText:
      'Explain the differences between saving and investing, including risk, return, diversification, and the time value of money.',
    responseType: 'long_text',
    helperPrompt: 'Compare bank savings accounts/CDs with stocks, bonds, and mutual/index funds...',
    resourceRefs: [
      {
        resourceId: 'personal-management-official',
        section: 'Requirement 4 — Saving & Investing Basics',
        url: officialUrl('personal-management'),
      },
    ],
    sortOrder: 4,
  },
  {
    id: 'pm-5',
    badgeId: 'personal-management',
    version: '2026',
    number: '5',
    title: 'Investment Vehicles & Market Tracking',
    officialText:
      'Explain common stocks, corporate/municipal bonds, and mutual funds, and track five publicly traded stocks or funds over a period of time.',
    responseType: 'table',
    fields: [
      { key: 'ticker', label: 'Company / Ticker', type: 'text', placeholder: 'e.g., AAPL / VTI' },
      { key: 'startPrice', label: 'Start Price ($)', type: 'currency' },
      { key: 'endPrice', label: 'End Price ($)', type: 'currency' },
      { key: 'notes', label: 'Reason for Change', type: 'text', placeholder: 'Market or company news' },
    ],
    resourceRefs: [
      {
        resourceId: 'personal-management-official',
        section: 'Requirement 5 — Stocks, Bonds & Mutual Funds',
        url: officialUrl('personal-management'),
      },
    ],
    sortOrder: 5,
  },
  {
    id: 'pm-6',
    badgeId: 'personal-management',
    version: '2026',
    number: '6',
    title: 'Insurance & Risk Management',
    officialText:
      'Explain the purpose of auto, health, homeowner/renter, and life insurance, and define deductibles, premiums, and coverage limits.',
    responseType: 'long_text',
    helperPrompt: 'Explain each insurance type and key policy terms...',
    resourceRefs: [
      {
        resourceId: 'personal-management-official',
        section: 'Requirement 6 — Insurance Fundamentals',
        url: officialUrl('personal-management'),
      },
    ],
    sortOrder: 6,
  },
  {
    id: 'pm-7',
    badgeId: 'personal-management',
    version: '2026',
    number: '7',
    title: 'Loans, Credit Cards, APR & Credit Scores',
    officialText:
      'Explain how loans and credit cards work, what APR and compound interest cost over time, and how to build and protect a strong credit score.',
    responseType: 'long_text',
    helperPrompt: 'Explain APR, minimum payments, secured vs. unsecured loans, and credit reports...',
    resourceRefs: [
      {
        resourceId: 'personal-management-official',
        section: 'Requirement 7 — Credit & Borrowing',
        url: officialUrl('personal-management'),
      },
    ],
    sortOrder: 7,
  },
  {
    id: 'pm-8',
    badgeId: 'personal-management',
    version: '2026',
    number: '8',
    title: 'Time Management & To-Do Schedule',
    officialText:
      'Demonstrate time management by creating a prioritized weekly schedule and task list, following it for a week, and evaluating your results.',
    responseType: 'multi_part',
    subRequirements: [
      sub(
        'pm-8a',
        '8a',
        'Prioritized Weekly Schedule',
        'Record your prioritized weekly tasks, deadlines, and time blocks.',
        'table',
        undefined,
        [
          { key: 'day', label: 'Day / Time', type: 'text', placeholder: 'Monday 4:00 PM' },
          { key: 'task', label: 'Task / Goal', type: 'text', placeholder: 'Homework, Troop prep, chores' },
          { key: 'priority', label: 'Priority', type: 'text', placeholder: 'High / Medium / Low' },
        ]
      ),
      sub(
        'pm-8b',
        '8b',
        'Schedule Evaluation',
        'Explain what worked well and what you would adjust in future weeks.',
        'long_text'
      ),
    ],
    resourceRefs: [
      {
        resourceId: 'personal-management-official',
        section: 'Requirement 8 — Time Management',
        url: officialUrl('personal-management'),
      },
    ],
    sortOrder: 8,
  },
  {
    id: 'pm-9',
    badgeId: 'personal-management',
    version: '2026',
    number: '9',
    title: 'Written Project Plan & Budget',
    officialText:
      'Prepare a written project plan for a personal, school, or Scouting project including goals, steps, timeline, resources needed, and a budget.',
    responseType: 'long_text',
    helperPrompt: 'Outline project objective, milestones, materials, timeline, and estimated budget...',
    resourceRefs: [
      {
        resourceId: 'personal-management-official',
        section: 'Requirement 9 — Project Planning',
        url: officialUrl('personal-management'),
      },
    ],
    sortOrder: 9,
  },
  {
    id: 'pm-10',
    badgeId: 'personal-management',
    version: '2026',
    number: '10',
    title: 'Career Research & Education Plan',
    officialText:
      'Choose a career you might want to pursue after high school, research the education, training, qualifications, and costs required, and discuss your findings with your counselor.',
    responseType: 'long_text',
    helperPrompt: 'Detail your chosen career, degree/training path, costs, and long-term outlook...',
    resourceRefs: [
      {
        resourceId: 'personal-management-official',
        section: 'Requirement 10 — Career Planning',
        url: officialUrl('personal-management'),
      },
    ],
    sortOrder: 10,
  },
];

const ALL_BADGE_SEEDS: BadgeSeed[] = [
  // 14 Eagle-Required Merit Badges (including Eagle Option Groups)
  {
    slug: 'camping',
    name: 'Camping',
    category: 'Eagle Required',
    isEagleRequired: true,
    description: 'Master outdoor camping skills, Leave No Trace ethics, gear packing, camp cooking, and 20 nights of Scout camping.',
  },
  {
    slug: 'citizenship-in-society',
    name: 'Citizenship in Society',
    category: 'Eagle Required',
    isEagleRequired: true,
    description: 'Explore ethical leadership, allyship, inclusion, and building welcoming communities rooted in the Scout Oath and Law.',
  },
  {
    slug: 'citizenship-in-the-community',
    name: 'Citizenship in the Community',
    category: 'Eagle Required',
    isEagleRequired: true,
    description: 'Understand local government structure, attend a public meeting, map community services, and complete 8 volunteer hours.',
  },
  {
    slug: 'citizenship-in-the-nation',
    name: 'Citizenship in the Nation',
    category: 'Eagle Required',
    isEagleRequired: true,
    description: 'Study the U.S. Constitution, Bill of Rights, branches of federal government, historic landmarks, and national news.',
  },
  {
    slug: 'citizenship-in-the-world',
    name: 'Citizenship in the World',
    category: 'Eagle Required',
    isEagleRequired: true,
    description: 'Examine international law, diplomacy, global organizations, world trade, and how nations cooperate.',
  },
  {
    slug: 'communication',
    name: 'Communication',
    category: 'Eagle Required',
    isEagleRequired: true,
    description: 'Develop active listening, public speaking, interviewing, visual storytelling, and event planning skills.',
  },
  {
    slug: 'cooking',
    name: 'Cooking',
    category: 'Eagle Required',
    isEagleRequired: true,
    description: 'Plan balanced menus, practice food safety, and cook meals at home, on campouts, and on the trail.',
  },
  {
    slug: 'cycling',
    name: 'Cycling',
    category: 'Eagle Required',
    isEagleRequired: true,
    eagleOptionGroup: 'Cycling / Hiking / Swimming',
    safetyNotice: 'Helmet use, bicycle safety inspection, and adult supervision per Guide to Safe Scouting are required on all rides.',
    description: 'Inspect and maintain a bicycle, master road safety rules, and complete progressive distance rides culminating in a 50-mile ride.',
  },
  {
    slug: 'emergency-preparedness',
    name: 'Emergency Preparedness',
    category: 'Eagle Required',
    isEagleRequired: true,
    eagleOptionGroup: 'Emergency Preparedness / Lifesaving',
    description: 'Learn prevention, protection, mitigation, response, and recovery for home, troop, and community emergencies.',
  },
  {
    slug: 'environmental-science',
    name: 'Environmental Science',
    category: 'Eagle Required',
    isEagleRequired: true,
    eagleOptionGroup: 'Environmental Science / Sustainability',
    description: 'Conduct ecology experiments, analyze pollution, study endangered species, and evaluate environmental impact statements.',
  },
  {
    slug: 'family-life',
    name: 'Family Life',
    category: 'Eagle Required',
    isEagleRequired: true,
    description: 'Complete a 90-day home duties log, lead an individual home project, plan a family meeting, and strengthen family relationships.',
  },
  {
    slug: 'first-aid',
    name: 'First Aid',
    category: 'Eagle Required',
    isEagleRequired: true,
    safetyNotice: 'Hands-on first-aid demonstrations and CPR/AED checks must be evaluated directly by your Merit Badge Counselor. Do not upload sensitive medical records.',
    description: 'Assess emergency scenes, treat wounds, burns, fractures, shock, and sudden illnesses, and assemble a first-aid kit.',
  },
  {
    slug: 'hiking',
    name: 'Hiking',
    category: 'Eagle Required',
    isEagleRequired: true,
    eagleOptionGroup: 'Cycling / Hiking / Swimming',
    safetyNotice: 'Follow buddy system, trip-plan filing, and Guide to Safe Scouting hydration/weather rules on all hikes.',
    description: 'Prepare conditioning plans, read topographic maps, practice trail safety, and complete progressive hikes up to 20 miles.',
  },
  {
    slug: 'lifesaving',
    name: 'Lifesaving',
    category: 'Eagle Required',
    isEagleRequired: true,
    eagleOptionGroup: 'Emergency Preparedness / Lifesaving',
    safetyNotice: 'Aquatics rescues and swim tests require Safe Swim Defense supervision and direct Merit Badge Counselor observation.',
    description: 'Master water rescue techniques, reaching/throwing assists, defensive strokes, and spinal injury management.',
  },
  {
    slug: 'personal-fitness',
    name: 'Personal Fitness',
    category: 'Eagle Required',
    isEagleRequired: true,
    safetyNotice: 'A current Scouting America Annual Health and Medical Record (AHMR) and dental exam are required prior to testing—do not upload medical forms into the app.',
    description: 'Complete physical fitness assessments, build a 12-week aerobic/strength/flexibility program, and track nutrition.',
    customRequirements: undefined,
  },
  {
    slug: 'personal-management',
    name: 'Personal Management',
    category: 'Eagle Required',
    isEagleRequired: true,
    description: 'Build a 13-week budget, compare major purchases, understand saving vs. investing, credit, insurance, and time management.',
    customRequirements: PERSONAL_MANAGEMENT_REQS,
  },
  {
    slug: 'sustainability',
    name: 'Sustainability',
    category: 'Eagle Required',
    isEagleRequired: true,
    eagleOptionGroup: 'Environmental Science / Sustainability',
    description: 'Audit household water, food, energy, and waste footprints and apply sustainable resource stewardship.',
  },
  {
    slug: 'swimming',
    name: 'Swimming',
    category: 'Eagle Required',
    isEagleRequired: true,
    eagleOptionGroup: 'Cycling / Hiking / Swimming',
    safetyNotice: 'In-water swim strokes and survival skills require Safe Swim Defense supervision and direct Merit Badge Counselor sign-off.',
    description: 'Demonstrate Safe Swim Defense principles, five swimming strokes, surface dives, and water survival floating.',
  },

  // All Remaining Active Scouting America Merit Badges (Alphabetical)
  { slug: 'american-business', name: 'American Business', category: 'Business & Careers', description: 'Explore free enterprise, business organization, financial statements, labor relations, and entrepreneurship.' },
  { slug: 'american-cultures', name: 'American Cultures', category: 'Citizenship & Leadership', description: 'Study the diverse cultural, ethnic, and heritage traditions that shape American communities.' },
  { slug: 'american-heritage', name: 'American Heritage', category: 'Citizenship & Leadership', description: 'Research historic landmarks, founding documents, local history, and American cultural traditions.' },
  { slug: 'american-labor', name: 'American Labor', category: 'Business & Careers', description: 'Examine the history of American workers, workplace safety laws, collective bargaining, and labor careers.' },
  { slug: 'animal-science', name: 'Animal Science', category: 'Nature & Conservation', description: 'Study livestock breeds, animal nutrition, genetics, veterinary care, and agricultural production.' },
  { slug: 'animation', name: 'Animation', category: 'STEM & Digital', description: 'Learn the 12 principles of animation, storyboarding, frame rates, and create original animated sequences.' },
  { slug: 'archaeology', name: 'Archaeology', category: 'Nature & Conservation', description: 'Understand excavation ethics, artifact preservation, stratigraphy, and cultural resource laws.' },
  { slug: 'archery', name: 'Archery', category: 'Outdoor & Aquatics', safetyNotice: 'Range shooting requires a certified Range Safety Officer and direct Merit Badge Counselor supervision.', description: 'Master archery range safety, bow and arrow maintenance, shooting form, and target scoring.' },
  { slug: 'architecture', name: 'Architecture', category: 'Trades & Skilled Crafts', description: 'Analyze architectural styles, sustainable building design, scale drawings, and site planning.' },
  { slug: 'art', name: 'Art', category: 'Arts, Hobbies & Sports', description: 'Explore composition, color theory, perspective, and create original works across multiple art media.' },
  { slug: 'artificial-intelligence', name: 'Artificial Intelligence', category: 'STEM & Digital', description: 'Understand machine learning, training data, neural networks, AI ethics, prompt engineering, and real-world AI applications.' },
  { slug: 'astronomy', name: 'Astronomy', category: 'STEM & Digital', description: 'Identify constellations, planets, telescopes, light pollution impacts, and observe night-sky objects.' },
  { slug: 'athletics', name: 'Athletics', category: 'Arts, Hobbies & Sports', description: 'Train in track, field, and conditioning events while tracking measurable athletic improvement.' },
  { slug: 'automotive-maintenance', name: 'Automotive Maintenance', category: 'Trades & Skilled Crafts', description: 'Inspect vehicle fluids, tires, brakes, battery, cooling systems, and perform routine car care safely.' },
  { slug: 'aviation', name: 'Aviation', category: 'STEM & Digital', description: 'Study aerodynamics, aircraft instruments, flight planning, air traffic control, and aerospace careers.' },
  { slug: 'backpacking', name: 'Backpacking', category: 'Outdoor & Aquatics', description: 'Plan lightweight backcountry treks, pack fit, water treatment, navigation, and multi-day wilderness trips.' },
  { slug: 'basketry', name: 'Basketry', category: 'Arts, Hobbies & Sports', description: 'Prepare reed and splint materials and weave functional round, square, and camp-stool baskets.' },
  { slug: 'bird-study', name: 'Bird Study', category: 'Nature & Conservation', description: 'Identify wild birds by sight and song, maintain a field notebook, and study avian habitats.' },
  { slug: 'bugling', name: 'Bugling', category: 'Arts, Hobbies & Sports', description: 'Learn brass embouchure, music notation, and perform official Scout bugle calls.' },
  { slug: 'canoeing', name: 'Canoeing', category: 'Outdoor & Aquatics', safetyNotice: 'On-water paddling and canoe rescues require Safety Afloat supervision and direct counselor evaluation.', description: 'Master canoe parts, PFD safety, tandem/solo strokes, self-rescue, and flatwater navigation.' },
  { slug: 'chemistry', name: 'Chemistry', category: 'STEM & Digital', description: 'Investigate chemical reactions, states of matter, laboratory safety, and everyday chemical products.' },
  { slug: 'chess', name: 'Chess', category: 'Arts, Hobbies & Sports', description: 'Learn algebraic notation, opening principles, tactical motifs, endgame checkmates, and tournament etiquette.' },
  { slug: 'climbing', name: 'Climbing', category: 'Outdoor & Aquatics', safetyNotice: 'Belaying, rappelling, and climbing require qualified instructor supervision under Climb On Safely.', description: 'Master climbing knots, harnesses, belay commands, safety checks, and climbing/rappelling techniques.' },
  { slug: 'coin-collecting', name: 'Coin Collecting', category: 'Arts, Hobbies & Sports', description: 'Understand mint marks, coin grading, U.S. coinage history, and numismatic preservation.' },
  { slug: 'collections', name: 'Collections', category: 'Arts, Hobbies & Sports', description: 'Organize, catalog, preserve, and present a personal collection with provenance notes.' },
  { slug: 'composite-materials', name: 'Composite Materials', category: 'Trades & Skilled Crafts', description: 'Study resins, reinforcing fibers, curing safety, and fabricate a composite project.' },
  { slug: 'crime-prevention', name: 'Crime Prevention', category: 'Citizenship & Leadership', description: 'Conduct home and neighborhood security assessments and learn community crime prevention strategies.' },
  { slug: 'cybersecurity', name: 'Cybersecurity', category: 'STEM & Digital', description: 'Protect accounts and networks, analyze threats, encryption, incident response, and digital privacy.' },
  { slug: 'dentistry', name: 'Dentistry', category: 'Health & Safety', description: 'Study oral anatomy, preventive dental hygiene, X-rays, and dental health professions.' },
  { slug: 'digital-technology', name: 'Digital Technology', category: 'STEM & Digital', description: 'Explore computing hardware, operating systems, cloud storage, digital citizenship, and software tools.' },
  { slug: 'disabilities-awareness', name: 'Disabilities Awareness', category: 'Citizenship & Leadership', description: 'Build empathy, evaluate accessibility in public spaces, and promote inclusion for people with disabilities.' },
  { slug: 'dog-care', name: 'Dog Care', category: 'Nature & Conservation', description: 'Learn responsible dog ownership, nutrition, grooming, obedience training, and canine health.' },
  { slug: 'drafting', name: 'Drafting', category: 'Trades & Skilled Crafts', description: 'Create orthographic, isometric, and CAD technical drawings with accurate dimensioning.' },
  { slug: 'electricity', name: 'Electricity', category: 'Trades & Skilled Crafts', description: 'Understand electrical safety, circuits, Ohm’s law, fuses/breakers, and build simple electrical devices.' },
  { slug: 'electronics', name: 'Electronics', category: 'STEM & Digital', description: 'Read schematics, solder safely, test resistors/capacitors/transistors, and build working circuits.' },
  { slug: 'energy', name: 'Energy', category: 'STEM & Digital', description: 'Analyze renewable and nonrenewable energy sources, energy conversion, and household conservation.' },
  { slug: 'engineering', name: 'Engineering', category: 'STEM & Digital', description: 'Apply the engineering design process, reverse-engineer a device, and test prototypes.' },
  { slug: 'entrepreneurship', name: 'Entrepreneurship', category: 'Business & Careers', description: 'Identify market opportunities, write a business plan, estimate startup costs, and pitch a venture.' },
  { slug: 'exploration', name: 'Exploration', category: 'Outdoor & Aquatics', description: 'Plan and execute an expedition with clear research objectives, logistics, safety, and field reporting.' },
  { slug: 'farm-mechanics', name: 'Farm Mechanics', category: 'Trades & Skilled Crafts', description: 'Inspect agricultural machinery, engines, hydraulics, and farm equipment safety.' },
  { slug: 'fingerprinting', name: 'Fingerprinting', category: 'Citizenship & Leadership', description: 'Classify arch, loop, and whorl ridge patterns and take clear rolled fingerprint sets.' },
  { slug: 'fire-safety', name: 'Fire Safety', category: 'Health & Safety', description: 'Understand fire chemistry, home escape planning, smoke alarms, fire extinguishers, and campfire safety.' },
  { slug: 'fish-and-wildlife-management', name: 'Fish and Wildlife Management', category: 'Nature & Conservation', description: 'Study habitat conservation, population management, food webs, and wildlife field practices.' },
  { slug: 'fishing', name: 'Fishing', category: 'Outdoor & Aquatics', description: 'Learn fishing regulations, knots, tackle setup, catch-and-release ethics, and catch/clean fish.' },
  { slug: 'fly-fishing', name: 'Fly-Fishing', category: 'Outdoor & Aquatics', description: 'Master fly-casting mechanics, aquatic entomology, fly tying, and stream conservation.' },
  { slug: 'forestry', name: 'Forestry', category: 'Nature & Conservation', description: 'Identify native trees, measure timber volume, study forest ecology, and wildfire management.' },
  { slug: 'game-design', name: 'Game Design', category: 'STEM & Digital', description: 'Analyze game mechanics, rules, balance, player feedback, and prototype/playtest an original game.' },
  { slug: 'gardening', name: 'Gardening', category: 'Nature & Conservation', description: 'Test soil, plan seasonal crops, manage pests sustainably, and harvest homegrown produce.' },
  { slug: 'genealogy', name: 'Genealogy', category: 'Citizenship & Leadership', description: 'Interview relatives, research primary records, and build a verified multi-generation family tree.' },
  { slug: 'geocaching', name: 'Geocaching', category: 'Outdoor & Aquatics', description: 'Use GPS coordinates, waypoints, Leave No Trace caching etiquette, and locate/hide geocaches.' },
  { slug: 'geology', name: 'Geology', category: 'Nature & Conservation', description: 'Identify rocks and minerals, study plate tectonics, geologic maps, and Earth’s natural resources.' },
  { slug: 'golf', name: 'Golf', category: 'Arts, Hobbies & Sports', description: 'Learn golf rules, course etiquette, swing fundamentals, club selection, and play rounds.' },
  { slug: 'graphic-arts', name: 'Graphic Arts', category: 'Arts, Hobbies & Sports', description: 'Study typography, layout design, color separation, and modern digital/offset printing.' },
  { slug: 'health-care-professions', name: 'Health Care Professions', category: 'Health & Safety', safetyNotice: 'Do not upload patient medical records or HIPAA-protected documents.', description: 'Explore clinical, allied health, nursing, pharmacy, and medical technology career paths.' },
  { slug: 'home-repairs', name: 'Home Repairs', category: 'Trades & Skilled Crafts', description: 'Safely perform practical household maintenance including drywall, plumbing, weatherstripping, and tool care.' },
  { slug: 'horsemanship', name: 'Horsemanship', category: 'Outdoor & Aquatics', safetyNotice: 'Mounted riding requires certified helmet use and qualified equestrian supervision.', description: 'Learn horse anatomy, grooming, tack care, stable safety, and riding control.' },
  { slug: 'indian-lore', name: 'Indian Lore', category: 'Citizenship & Leadership', description: 'Study the history, governance, crafts, and living cultures of Indigenous peoples of North America.' },
  { slug: 'insect-study', name: 'Insect Study', category: 'Nature & Conservation', description: 'Observe insect life cycles, pollination, social insects, and document 20 species in the field.' },
  { slug: 'inventing', name: 'Inventing', category: 'STEM & Digital', description: 'Identify everyday problems, brainstorm solutions, understand patents, and build a working prototype.' },
  { slug: 'journalism', name: 'Journalism', category: 'Arts, Hobbies & Sports', description: 'Practice news reporting, interviewing, media ethics, fact-checking, and editorial writing.' },
  { slug: 'kayaking', name: 'Kayaking', category: 'Outdoor & Aquatics', safetyNotice: 'On-water kayaking requires Safety Afloat supervision and direct Merit Badge Counselor observation.', description: 'Demonstrate kayak safety, wet exits, forward/sweep/draw strokes, and paddling control.' },
  { slug: 'landscape-architecture', name: 'Landscape Architecture', category: 'Trades & Skilled Crafts', description: 'Analyze site drainage, native plantings, grading, and design a functional outdoor space.' },
  { slug: 'law', name: 'Law', category: 'Citizenship & Leadership', description: 'Study the U.S. legal system, civil vs. criminal law, jury trials, contracts, and legal careers.' },
  { slug: 'leatherwork', name: 'Leatherwork', category: 'Trades & Skilled Crafts', description: 'Learn leather tanning types, tooling, lacing, stitching, and craft a finished leather item.' },
  { slug: 'medicine', name: 'Medicine', category: 'Health & Safety', safetyNotice: 'Do not upload personal or patient medical records (HIPAA).', description: 'Study medical history, diagnostic exams, public health prevention, and physician specialties.' },
  { slug: 'metalwork', name: 'Metalwork', category: 'Trades & Skilled Crafts', description: 'Practice shop safety and fabricate projects in sheet metal, foundry, or blacksmithing.' },
  { slug: 'mining-in-society', name: 'Mining in Society', category: 'Trades & Skilled Crafts', description: 'Explore mineral extraction, mine safety, reclamation, and everyday uses of mined resources.' },
  { slug: 'model-design-and-building', name: 'Model Design and Building', category: 'Arts, Hobbies & Sports', description: 'Read scale plans, select modeling materials, and construct a detailed scale model.' },
  { slug: 'motorboating', name: 'Motorboating', category: 'Outdoor & Aquatics', safetyNotice: 'On-water motorboat operation requires Safety Afloat supervision and state boating compliance.', description: 'Master boating rules of the road, engine checks, docking, anchoring, and emergency procedures.' },
  { slug: 'moviemaking', name: 'Moviemaking', category: 'Arts, Hobbies & Sports', description: 'Write a script, storyboard shots, capture audio/video, and edit a short film.' },
  { slug: 'music', name: 'Music', category: 'Arts, Hobbies & Sports', description: 'Study musical notation, instrument families, composition, and perform solo or ensemble pieces.' },
  { slug: 'nature', name: 'Nature', category: 'Nature & Conservation', description: 'Investigate ecosystems, food chains, and identify birds, mammals, plants, insects, and rocks.' },
  { slug: 'nuclear-science', name: 'Nuclear Science', category: 'STEM & Digital', description: 'Understand atomic structure, radiation safety, nuclear medicine, and nuclear power generation.' },
  { slug: 'oceanography', name: 'Oceanography', category: 'Nature & Conservation', description: 'Study ocean currents, tides, marine ecosystems, seafloor geology, and ocean conservation.' },
  { slug: 'orienteering', name: 'Orienteering', category: 'Outdoor & Aquatics', description: 'Read topographic contour maps, take compass bearings, pace distances, and complete orienteering courses.' },
  { slug: 'painting', name: 'Painting', category: 'Arts, Hobbies & Sports', description: 'Prepare surfaces, select primers/coatings, apply brush/roller techniques, and dispose of paint safely.' },
  { slug: 'pets', name: 'Pets', category: 'Nature & Conservation', description: 'Care for a household pet over four months, tracking feeding, habitat hygiene, and veterinary wellness.' },
  { slug: 'photography', name: 'Photography', category: 'Arts, Hobbies & Sports', description: 'Master exposure, composition, lighting, focal length, and create a visual story portfolio.' },
  { slug: 'pioneering', name: 'Pioneering', category: 'Outdoor & Aquatics', description: 'Tie essential knots and lashings, build rope tackle, and construct a full-scale camp structure.' },
  { slug: 'plant-science', name: 'Plant Science', category: 'Nature & Conservation', description: 'Study photosynthesis, soil nutrients, propagation, and agronomy/horticulture practices.' },
  { slug: 'plumbing', name: 'Plumbing', category: 'Trades & Skilled Crafts', description: 'Understand water supply and DWV systems, pipe joining, fixtures, and backflow prevention.' },
  { slug: 'pottery', name: 'Pottery', category: 'Arts, Hobbies & Sports', description: 'Learn clay preparation, hand-building, wheel throwing, glazing, and kiln firing safety.' },
  { slug: 'programming', name: 'Programming', category: 'STEM & Digital', description: 'Write, debug, and modify software programs across multiple languages while practicing intellectual property ethics.' },
  { slug: 'public-health', name: 'Public Health', category: 'Health & Safety', description: 'Examine epidemiology, sanitation, water treatment, disease prevention, and community health agencies.' },
  { slug: 'public-speaking', name: 'Public Speaking', category: 'Citizenship & Leadership', description: 'Prepare and deliver structured speeches, impromptu talks, and persuasive presentations.' },
  { slug: 'pulp-and-paper', name: 'Pulp and Paper', category: 'Trades & Skilled Crafts', description: 'Study papermaking fibers, recycling processes, sustainable forestry, and make handmade paper.' },
  { slug: 'radio', name: 'Radio', category: 'STEM & Digital', description: 'Learn radio wave propagation, FCC rules, emergency communications, and amateur radio operation.' },
  { slug: 'railroading', name: 'Railroading', category: 'Arts, Hobbies & Sports', description: 'Study railroad operations, grade-crossing safety, signals, locomotive types, and rail history.' },
  { slug: 'reading', name: 'Reading', category: 'Arts, Hobbies & Sports', description: 'Read books across multiple genres, explore library catalogs, and share book reviews.' },
  { slug: 'reptile-and-amphibian-study', name: 'Reptile and Amphibian Study', category: 'Nature & Conservation', description: 'Identify native reptiles and amphibians, study their habitats, and promote conservation.' },
  { slug: 'rifle-shooting', name: 'Rifle Shooting', category: 'Outdoor & Aquatics', safetyNotice: 'Live-fire shooting requires an NRA/Scouting America certified Range Safety Officer and Instructor.', description: 'Practice firearm safety rules, marksmanship positions, sight alignment, and target qualification.' },
  { slug: 'robotics', name: 'Robotics', category: 'STEM & Digital', description: 'Design, build, program, and test an autonomous or remote-controlled robot in an engineering notebook.' },
  { slug: 'rowing', name: 'Rowing', category: 'Outdoor & Aquatics', safetyNotice: 'On-water rowing requires Safety Afloat supervision and direct Merit Badge Counselor observation.', description: 'Master rowboat safety, launching, feathering strokes, maneuvering, and boat rescue.' },
  { slug: 'safety', name: 'Safety', category: 'Health & Safety', description: 'Conduct home hazard inspections, build emergency readiness plans, and promote community safety.' },
  { slug: 'salesmanship', name: 'Salesmanship', category: 'Business & Careers', description: 'Learn ethical selling, customer needs analysis, product presentation, and record-keeping.' },
  { slug: 'scholarship', name: 'Scholarship', category: 'Citizenship & Leadership', description: 'Maintain strong academic standing, develop study habits, and explore higher education pathways.' },
  { slug: 'scouting-heritage', name: 'Scouting Heritage', category: 'Citizenship & Leadership', description: 'Explore Baden-Powell’s founding of Scouting, U.S. Scouting milestones, and preserve troop history.' },
  { slug: 'scuba-diving', name: 'Scuba Diving', category: 'Outdoor & Aquatics', safetyNotice: 'Requires open-water scuba certification and direct supervision by a certified scuba instructor.', description: 'Learn diving physics, buoyancy control, dive tables/computers, and underwater safety.' },
  { slug: 'sculpture', name: 'Sculpture', category: 'Arts, Hobbies & Sports', description: 'Model clay/plaster forms, carve or assemble 3D sculptures, and study sculptural artists.' },
  { slug: 'search-and-rescue', name: 'Search and Rescue', category: 'Health & Safety', description: 'Learn Incident Command System (ICS), search grid patterns, lost-person behavior, and field comms.' },
  { slug: 'shotgun-shooting', name: 'Shotgun Shooting', category: 'Outdoor & Aquatics', safetyNotice: 'Live-fire shotgun shooting requires an NRA/Scouting America certified Range Safety Officer and Instructor.', description: 'Master shotgun safety, choke/ammunition selection, moving-target lead, and clay target shooting.' },
  { slug: 'signs-signals-and-codes', name: 'Signs, Signals, and Codes', category: 'Citizenship & Leadership', description: 'Learn Morse code, semaphore, American Sign Language basics, trail signs, and Braille.' },
  { slug: 'skating', name: 'Skating', category: 'Arts, Hobbies & Sports', description: 'Practice rink/trail safety, balance, stops, turns, and agility on ice, roller, or inline skates.' },
  { slug: 'small-boat-sailing', name: 'Small-Boat Sailing', category: 'Outdoor & Aquatics', safetyNotice: 'On-water sailing requires Safety Afloat supervision and direct Merit Badge Counselor evaluation.', description: 'Learn sailing terminology, rigging, points of sail, tacking/jibing, and capsize recovery.' },
  { slug: 'snow-sports', name: 'Snow Sports', category: 'Outdoor & Aquatics', description: 'Master cold-weather layering, alpine/Nordic/snowboard safety code, and slope control skills.' },
  { slug: 'soil-and-water-conservation', name: 'Soil and Water Conservation', category: 'Nature & Conservation', description: 'Study soil horizons, erosion control, watersheds, hydrologic cycle, and water quality testing.' },
  { slug: 'space-exploration', name: 'Space Exploration', category: 'STEM & Digital', description: 'Study rocketry physics, orbital mechanics, space missions, and build/launch a model rocket safely.' },
  { slug: 'sports', name: 'Sports', category: 'Arts, Hobbies & Sports', description: 'Train in two organized sports, track conditioning, injury prevention, and sportsmanship.' },
  { slug: 'stamp-collecting', name: 'Stamp Collecting', category: 'Arts, Hobbies & Sports', description: 'Identify perforations, watermarks, postal history, and mount a thematic stamp exhibit.' },
  { slug: 'surveying', name: 'Surveying', category: 'Trades & Skilled Crafts', description: 'Measure angles, elevations, and traverse distances to plot an accurate boundary map.' },
  { slug: 'textile', name: 'Textile', category: 'Trades & Skilled Crafts', description: 'Examine natural and synthetic fibers, weaving/knitting structures, and fabric testing.' },
  { slug: 'theater', name: 'Theater', category: 'Arts, Hobbies & Sports', description: 'Explore acting, stagecraft, directing, script analysis, and theatrical production roles.' },
  { slug: 'traffic-safety', name: 'Traffic Safety', category: 'Health & Safety', description: 'Study impaired/distracted driving prevention, stopping distances, vehicle safety tech, and road signs.' },
  { slug: 'truck-transportation', name: 'Truck Transportation', category: 'Business & Careers', description: 'Examine freight logistics, commercial driver safety regulations, supply chains, and fleet operations.' },
  { slug: 'veterinary-medicine', name: 'Veterinary Medicine', category: 'Health & Safety', description: 'Study small-animal, livestock, and wildlife veterinary care, zoonotic diseases, and clinical practice.' },
  { slug: 'water-sports', name: 'Water Sports', category: 'Outdoor & Aquatics', safetyNotice: 'Towed water sports require Safety Afloat supervision, boat spotter, and direct counselor evaluation.', description: 'Master water-skiing/wakeboarding hand signals, deep-water starts, and boat tow safety.' },
  { slug: 'weather', name: 'Weather', category: 'STEM & Digital', description: 'Read weather maps, identify cloud types, understand severe storms, and log daily meteorological data.' },
  { slug: 'welding', name: 'Welding', category: 'Trades & Skilled Crafts', safetyNotice: 'Welding requires proper PPE (auto-darkening helmet, leather gloves/jacket) and qualified shop supervision.', description: 'Master welding safety, joint preparation, and produce sound welds using arc/MIG/TIG processes.' },
  { slug: 'whitewater', name: 'Whitewater', category: 'Outdoor & Aquatics', safetyNotice: 'Moving-water paddling requires Safety Afloat supervision, helmet/PFD, and direct counselor observation.', description: 'Read river currents, eddies, and rapids, and demonstrate ferrying and swiftwater rescue skills.' },
  { slug: 'wilderness-survival', name: 'Wilderness Survival', category: 'Outdoor & Aquatics', description: 'Assemble a survival kit, build natural shelters, purify water, signal for rescue, and spend a night in your shelter.' },
  { slug: 'wood-carving', name: 'Wood Carving', category: 'Trades & Skilled Crafts', description: 'Practice knife and chisel safety, wood grain selection, sharpening, and carve relief/in-the-round projects.' },
  { slug: 'woodwork', name: 'Woodwork', category: 'Trades & Skilled Crafts', description: 'Measure, cut, join, sand, and finish a practical woodworking project using safe shop practices.' },
];

export const BADGE_LIST: BadgeDefinition[] = ALL_BADGE_SEEDS.map((seed) => {
  const requirements = seed.customRequirements ?? buildStandardRequirements(seed);
  return {
    id: seed.slug,
    name: seed.name,
    slug: seed.slug,
    imageUrl: `emblem:${seed.slug}`,
    description: seed.description,
    isEagleRequired: Boolean(seed.isEagleRequired),
    eagleOptionGroup: seed.eagleOptionGroup,
    category: seed.category,
    safetyNotice: seed.safetyNotice,
    officialPageUrl: officialUrl(seed.slug),
    activeVersion: '2026',
    versions: {
      '2026': {
        versionId: '2026',
        effectiveDate: '2026-01-01',
        sourceUrl: officialUrl(seed.slug),
        sourceLabel: `Scouting.org Official ${seed.name} Merit Badge Page`,
        lastVerified: '2026-12-01',
        requirements,
      },
    },
  };
});

export const BADGE_CATALOG: Record<string, BadgeDefinition> = Object.fromEntries(
  BADGE_LIST.map((b) => [b.id, b])
);

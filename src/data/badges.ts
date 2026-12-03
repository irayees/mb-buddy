import { BadgeDefinition, RequirementDefinition, ResponseType, SubRequirementDefinition } from '../types/badge';

export const SUPPORTED_BADGE_IDS = ['personal-management', 'citizenship-in-the-nation', 'citizenship-in-the-world'] as const;
const VERIFIED = '2026-12-02';
const VERSION = '2026-33216';
const url = (slug: string) => `https://www.scouting.org/merit-badges/${slug}/`;

function leaf(id: string, badgeId: string, number: string, text: string, responseType: ResponseType = 'long_text', extra: Partial<RequirementDefinition> = {}): RequirementDefinition {
  return { id, badgeId, version: VERSION, number, officialText: text, responseType, kind: 'response', sortOrder: Number(number.replace(/[^0-9].*$/, '')) || 0, validation: { manualReadyAllowed: ['short_text', 'long_text'].includes(responseType) }, ...extra };
}
function group(id: string, badgeId: string, number: string, text: string, children: RequirementDefinition[], extra: Partial<RequirementDefinition> = {}): RequirementDefinition {
  return { id, badgeId, version: VERSION, number, officialText: text, responseType: 'multi_part', kind: 'group', children, subRequirements: children as unknown as SubRequirementDefinition[], sortOrder: Number(number), ...extra };
}
function choice(id: string, badgeId: string, number: string, text: string, children: RequirementDefinition[], requiredCount: number): RequirementDefinition {
  return group(id, badgeId, number, text, children, { kind: 'choice_group', choiceRule: { requiredCount, maximumSelections: requiredCount } });
}

const pm = 'personal-management';
const personalManagement: RequirementDefinition[] = [
  group('pm-1', pm, '1', 'Do the following:', [
    leaf('pm-1a', pm, '1a', 'Choose an item that your family might want to purchase that is considered a major expense.', 'long_text'),
    group('pm-1b', pm, '1b', 'Write a plan that tells how your family would save money for the purchase identified in requirement 1(a).', [
      leaf('pm-1b-1', pm, '1b(1)', 'Discuss the plan with your merit badge counselor.', 'long_text'), leaf('pm-1b-2', pm, '1b(2)', 'Discuss the plan with your family.', 'long_text'), leaf('pm-1b-3', pm, '1b(3)', 'Discuss how other family needs must be considered in this plan.', 'long_text'),
    ]),
    group('pm-1c', pm, '1c', 'Develop a written shopping strategy for the purchase identified in requirement 1(a).', [
      leaf('pm-1c-1', pm, '1c(1)', 'Determine the quality of the item or service (using consumer publications or rating systems).', 'table', { fields: [{ key: 'source', label: 'Source', type: 'text' }, { key: 'quality', label: 'Quality findings', type: 'text' }] }),
      leaf('pm-1c-2', pm, '1c(2)', 'Comparison shop for the item. Find out where you can buy the item for the best price. Provide prices from at least two different price sources. Consider alternatives, buying used, and waiting for a sale.', 'table', { fields: [{ key: 'source', label: 'Price source', type: 'text' }, { key: 'price', label: 'Price', type: 'currency' }, { key: 'notes', label: 'Notes', type: 'text' }] }),
    ]),
  ]),
  group('pm-2', pm, '2', 'Do the following for a budget reflecting expected income, expenses, and savings for 13 consecutive weeks.', [
    leaf('pm-2a', pm, '2a', 'Prepare a budget reflecting your expected income (allowance, gifts, wages), expenses, and savings for a period of 13 consecutive weeks.', 'budget', { pdf: { renderer: 'money_13_week', landscape: true } }),
    leaf('pm-2b', pm, '2b', 'Compare expected income with expected expenses. If expenses exceed budget income, determine steps to balance your budget. If income exceeds budget expenses, state how you would use the excess money.', 'long_text'),
    leaf('pm-2c', pm, '2c', 'Track and record your actual income, expenses, and savings for 13 consecutive weeks (the same 13-week period for which you budgeted). When complete, present the records to your counselor.', 'budget', { pdf: { renderer: 'money_13_week', landscape: true } }),
    leaf('pm-2d', pm, '2d', 'Compare your budget with your actual income and expenses to understand when your budget worked and when it did not work. With your counselor, discuss what you might do differently the next time.', 'long_text'),
  ]),
  choice('pm-3', pm, '3', 'Discuss with your counselor FIVE of the following concepts:', [
    'The emotions you feel when you receive money.', 'How the amount of money you have with you affects your spending habits.', "Your thoughts when you buy something new and your thoughts about the same item three months later. Explain buyer's remorse.", 'How hunger affects you when shopping for food items.', 'Your experience of an item purchased after seeing or hearing advertisements for it.', 'What happens when you put money into a savings account.', 'Charitable giving: explain its purpose and your thoughts about it.', 'What you can do to better manage your money.',
  ].map((text, index) => leaf(`pm-3${String.fromCharCode(97 + index)}`, pm, `3${String.fromCharCode(97 + index)}`, text)), 5),
  group('pm-4', pm, '4', 'Explain the following to your counselor:', ['The differences between saving and investing, including reasons for using one over the other.', 'The concepts of return on investment and risk and how they are related.', 'The concepts of simple interest and compound interest.', 'The concept of diversification in investing.', 'Why it is important to save and invest for retirement.'].map((text, index) => leaf(`pm-4${String.fromCharCode(97 + index)}`, pm, `4${String.fromCharCode(97 + index)}`, text))),
  group('pm-5', pm, '5', 'Explain to your counselor what the following investments are and how each works:', ['Common stocks', 'Mutual funds', 'Life insurance', 'A certificate of deposit (CD)', 'A savings account', 'A U.S. savings bond'].map((text, index) => leaf(`pm-5${String.fromCharCode(97 + index)}`, pm, `5${String.fromCharCode(97 + index)}`, text))),
  group('pm-6', pm, '6', 'Explain why people might purchase the following types of insurance and how they work:', ['Automobile', 'Health', "Homeowner's/renter's", 'Whole life and term life'].map((text, index) => leaf(`pm-6${String.fromCharCode(97 + index)}`, pm, `6${String.fromCharCode(97 + index)}`, text))),
  group('pm-7', pm, '7', 'Explain to your counselor the following:', ['What a loan is, what interest is, and how APR measures the true cost of a loan.', 'The different ways to borrow money.', 'The differences between a charge card, debit card, and credit card, including costs and pitfalls and why it is unwise to make only the minimum payment.', 'Credit reports and how personal responsibility can affect your credit report.', 'Ways to reduce or eliminate debt.'].map((text, index) => leaf(`pm-7${String.fromCharCode(97 + index)}`, pm, `7${String.fromCharCode(97 + index)}`, text))),
  group('pm-8', pm, '8', 'Demonstrate to your counselor your understanding of time management by doing the following:', [
    leaf('pm-8a', pm, '8a', 'Write a to-do list of tasks or activities that must be done in the coming week. List these in order of importance to you.', 'table', { fields: [{ key: 'priority', label: 'Priority', type: 'number' }, { key: 'task', label: 'Task or activity', type: 'text' }] }),
    leaf('pm-8b', pm, '8b', 'Make a seven-day calendar or schedule. Put in set activities, then plan when you will do all the tasks from your to-do list between those activities.', 'table', { fields: [{ key: 'day', label: 'Day / time', type: 'text' }, { key: 'activity', label: 'Activity', type: 'text' }, { key: 'task', label: 'Planned task', type: 'text' }], pdf: { renderer: 'weekly_schedule' } }),
    leaf('pm-8c', pm, '8c', 'Follow the one-week schedule you planned. Keep a daily diary or journal during each of the seven days.', 'table', { fields: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'task', label: 'Task', type: 'text' }, { key: 'actual', label: 'When completed / reflection', type: 'text' }] }),
    leaf('pm-8d', pm, '8d', 'With your counselor, review your to-do list, one-week schedule, and diary/journal to understand when your schedule worked and when it did not work. Discuss what you might do differently.', 'long_text'),
  ]),
  group('pm-9', pm, '9', 'Prepare a written project plan demonstrating the steps below, including the desired outcome. This is a project on paper, not a real-life project. Discuss your completed project plan with your counselor.', ['Define the project and goal.', 'Develop a timeline from beginning to completion.', 'Describe the project.', 'Develop a list of resources and identify how they help achieve your goal.', 'Develop a budget for your project.'].map((text, index) => leaf(`pm-9${String.fromCharCode(97 + index)}`, pm, `9${String.fromCharCode(97 + index)}`, text))),
  group('pm-10', pm, '10', 'Do the following:', [leaf('pm-10a', pm, '10a', 'Choose a career you might want to enter after high school or college graduation. Discuss the needed qualifications, education, skills, and experience.', 'long_text'), leaf('pm-10b', pm, '10b', 'Explain the associated costs to pursue this career, how you could prepare for these costs, and how you might make up for any shortfall.', 'long_text')]),
];

const nation = 'citizenship-in-the-nation';
const citizenshipNation: RequirementDefinition[] = [
  leaf('citnation-1', nation, '1', 'What is the Constitution of the United States? What does the Constitution do? What principles does it reflect? Why is it important to have a Constitution?'),
  leaf('citnation-2', nation, '2', 'List the six purposes for creating the United States Constitution set forth in the Preamble to the Constitution. How do these purposes affect your family and community?'),
  group('citnation-3', nation, '3', 'List the three branches of the United States government. Explain:', ['The function of each branch of government.', 'Why it is important to divide powers among different branches.', 'How each branch checks and balances the others.', 'How citizens can be involved in each branch of government.'].map((text, index) => leaf(`citnation-3${String.fromCharCode(97 + index)}`, nation, `3${String.fromCharCode(97 + index)}`, text))),
  group('citnation-4', nation, '4', 'Discuss the importance of:', ['The Declaration of Independence.', 'The Bill of Rights and the 14th Amendment.', 'E Pluribus Unum, the traditional United States motto.'].map((text, index) => leaf(`citnation-4${String.fromCharCode(97 + index)}`, nation, `4${String.fromCharCode(97 + index)}`, text))),
  leaf('citnation-5', nation, '5', 'Watch the national evening news for five days in a row or read the main stories in a national media organization for five days in a row. Discuss the national issues learned about with your counselor. Choose one issue and explain how it affects you, your family, and community.', 'table', { fields: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'source', label: 'Source / main story', type: 'text' }, { key: 'issue', label: 'Issue notes', type: 'text' }] }),
  leaf('citnation-6', nation, '6', "With your counselor's approval, choose a speech of national historical importance. Explain who the author was, historical context, difficulties the nation faced, what the author said, why it is important, and choose a sentence or two that has significant meaning to you and explain why."),
  choice('citnation-7', nation, '7', 'Do TWO of the following:', ['Visit a National Historic Landmark or National Register site and tell your counselor what you learned.', 'Tour your state capitol building or the U.S. Capitol and tell what you learned.', 'Tour a federal facility and explain its function and service to the nation.', 'Choose a United States national monument and explain what you learned and why it is important.'].map((text, index) => leaf(`citnation-7${String.fromCharCode(97 + index)}`, nation, `7${String.fromCharCode(97 + index)}`, text)), 2),
  leaf('citnation-8', nation, '8', 'Name your representatives in the United States Congress. Write to your representative in Congress explaining your views on a national issue. Show your correspondence, along with any response, to your counselor.', 'long_text'),
];

const world = 'citizenship-in-the-world';
const citizenshipWorld: RequirementDefinition[] = [
  leaf('citworld-1', world, '1', 'Explain what citizenship in the world means to you and what you think it takes to be a good world citizen.'),
  leaf('citworld-2', world, '2', 'Explain how one becomes a citizen in the United States, and explain the rights, duties, and obligations of U.S. citizenship. Discuss similarities and differences between the rights, duties, and obligations of U.S. citizens and citizens of two other countries.'),
  group('citworld-3', world, '3', 'Do the following:', [leaf('citworld-3a', world, '3a', "Pick a current world event. Discuss how a country's national interest and its relationship with other countries might affect its security, economy, values, and the health of its citizens."), leaf('citworld-3b', world, '3b', "Select a foreign country and discuss how its geography, natural resources, and climate influence its economy and global partnerships with other countries.")]),
  choice('citworld-4', world, '4', 'Do TWO of the following:', [
    'Explain international law and how it differs from national law. Explain the role of international law and how international law can be used as a tool for conflict resolution.',
    'Using current resources, observe an issue involving international trade, foreign exchange, balance of payments, tariffs, and free trade. Explain why countries must cooperate for world trade and global competition to thrive.',
    'Select TWO of the following organizations and describe their role in the world: the United Nations and UNICEF; International Court of Justice; Interpol; World Organization of the Scout Movement; World Health Organization; Amnesty International; International Federation of Red Cross and Red Crescent Societies; CARE; or European Union.',
  ].map((text, index) => leaf(`citworld-4${String.fromCharCode(97 + index)}`, world, `4${String.fromCharCode(97 + index)}`, text)), 2),
  group('citworld-5', world, '5', 'Do the following:', [leaf('citworld-5a', world, '5a', 'Discuss the differences between constitutional and nonconstitutional governments.'), leaf('citworld-5b', world, '5b', 'Name at least five different types of governments currently in power in the world.'), leaf('citworld-5c', world, '5c', 'Show on a world map countries that use each of these five different forms of government.')]),
  group('citworld-6', world, '6', 'Do the following:', [leaf('citworld-6a', world, '6a', 'Explain how a government is represented abroad and how the United States government is accredited to international organizations.'), leaf('citworld-6b', world, '6b', 'Describe the roles of an ambassador, consul, Bureau of Global Public Affairs, and United States and Foreign Commercial Service in foreign relations.'), leaf('citworld-6c', world, '6c', 'Explain the purpose of a passport and visa for international travel.')]),
  choice('citworld-7', world, '7', 'Do TWO of the following (with parent or guardian permission) and share with your counselor what you have learned:', ['Visit the website of the U.S. State Department and learn about an issue.', 'Visit an international news organization or foreign government website, or examine a foreign newspaper, and find a story about a human right realized in the United States that is not recognized in another country.', 'Visit with a student or Scout from another country and discuss typical values, holidays, ethnic foods, and traditions.', 'Attend or participate in a World Organization of the Scouting Movement event.', 'Participate in or attend an international event in your area.'].map((text, index) => leaf(`citworld-7${String.fromCharCode(97 + index)}`, world, `7${String.fromCharCode(97 + index)}`, text)), 2),
];

function makeBadge(id: string, name: string, category: string, description: string, requirements: RequirementDefinition[]): BadgeDefinition {
  return { id, name, slug: id, imageUrl: `/assets/badges/${id}.svg`, description, isEagleRequired: true, category, officialPageUrl: url(id), activeVersion: VERSION, versions: { [VERSION]: { versionId: VERSION, sourceUrl: url(id), sourceLabel: 'Scouting America Merit Badge Hub', lastVerified: VERIFIED, requirements } } };
}

export const BADGE_LIST: BadgeDefinition[] = [
  makeBadge(pm, 'Personal Management', 'Personal Development', 'Build practical skills for managing money, time, projects, and future plans.', personalManagement),
  makeBadge(nation, 'Citizenship in the Nation', 'Citizenship', 'Understand the Constitution, government, history, current issues, and active citizenship.', citizenshipNation),
  makeBadge(world, 'Citizenship in the World', 'Citizenship', 'Explore global citizenship, international relationships, cultures, and cooperation.', citizenshipWorld),
];
export const BADGE_CATALOG: Record<string, BadgeDefinition> = Object.fromEntries(BADGE_LIST.map((badge) => [badge.id, badge]));
export const BADGE_CATEGORIES = ['All', 'Personal Development', 'Citizenship'] as const;

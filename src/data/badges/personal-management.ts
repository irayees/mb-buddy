import { BadgeDefinition } from '../../types/badge';
import { req, res, sub } from './helpers';

const ID = 'personal-management';

export const PERSONAL_MANAGEMENT: BadgeDefinition = {
  id: ID,
  name: 'Personal Management',
  slug: ID,
  imageUrl: `emblem:${ID}`,
  description:
    'Plan a major purchase, track a 13-week budget, understand saving, investing, insurance, credit, time management, and project planning.',
  isEagleRequired: true,
  category: 'Eagle Required',
  officialPageUrl: 'https://www.scouting.org/merit-badges/personal-management/',
  pamphletPdfUrl:
    'https://filestore.scouting.org/filestore/Merit_Badge_ReqandRes/Pamphlets/Personal%20Management.pdf',
  scoutShopUrl: 'https://www.scoutshop.org/',
  activeVersion: '2026',
  versions: {
    '2026': {
      versionId: '2026',
      effectiveDate: '2026-01-01',
      sourceUrl: 'https://www.scouting.org/merit-badges/personal-management/',
      sourceLabel: 'Scouting.org Official Personal Management Requirements',
      lastVerified: '2026-12-01',
      requirements: [
        req(ID, 'pm-1', '1', 'Do the following:', 'multi_part', 1, {
          subRequirements: [
            sub(
              'pm-1a',
              '(a)',
              'Choose an item that your family might want to purchase that is considered a major expense.',
              'short_text'
            ),
            sub(
              'pm-1b',
              '(b)',
              'Write a plan that tells how your family would save money for the purchase identified in requirement 1(a).',
              'long_text',
              {
                resources: [
                  res('How To Create a Weekly Savings Plan (video)', 'https://youtu.be/WG7j91s-E20&t=37', 'video'),
                  res('Why and How To Save, Budgeting and Saving (video)', 'https://youtu.be/cnW_HDIBmz4', 'video'),
                ],
              }
            ),
            sub('pm-1b-1', '(b)(1)', 'Discuss the plan with your counselor.', 'long_text'),
            sub('pm-1b-2', '(b)(2)', 'Discuss the plan with your family.', 'long_text'),
            sub('pm-1b-3', '(b)(3)', 'Discuss how other family needs must be considered in this plan.', 'long_text'),
            sub(
              'pm-1c',
              '(c)',
              'Develop a written shopping strategy for the purchase identified in requirement 1(a).',
              'long_text',
              {
                resources: [
                  res(
                    'How To Determine Product Quality (website)',
                    'https://awiseconsumer.com/how-to-determine-product-quality-before-buying/',
                    'website'
                  ),
                  res('Can You Really Trust Online Reviews? (video)', 'https://youtu.be/MfriPbc8hxM', 'video'),
                  res('Inside the Consumer Reports Test Lab (video)', 'https://youtu.be/nRMp8tVrWk4', 'video'),
                ],
              }
            ),
            sub(
              'pm-1c-1',
              '(c)(1)',
              'Determine the quality of the item or service (using consumer publications or rating systems).',
              'long_text',
              {
                resources: [
                  res(
                    'How To Determine Product Quality (website)',
                    'https://awiseconsumer.com/how-to-determine-product-quality-before-buying/',
                    'website'
                  ),
                  res('Can You Really Trust Online Reviews? (video)', 'https://youtu.be/MfriPbc8hxM', 'video'),
                  res('Inside the Consumer Reports Test Lab (video)', 'https://youtu.be/nRMp8tVrWk4', 'video'),
                ],
              }
            ),
            sub(
              'pm-1c-2',
              '(c)(2)',
              'Comparison shop for the item. Find out where you can buy the item for the best price. (Provide prices from at least two different price sources.) Call around; study ads. Look for a sale or discount coupon. Consider alternatives. Can you buy the item used? Should you wait for a sale?',
              'table',
              {
                fields: [
                  { key: 'source', label: 'Store / Price Source', type: 'text', placeholder: 'Store 1 / Store 2 / Used' },
                  { key: 'model', label: 'Model / Condition', type: 'text', placeholder: 'New / Refurbished / Used' },
                  { key: 'price', label: 'Price ($)', type: 'currency' },
                  { key: 'notes', label: 'Sale / Coupon / Alternative Notes', type: 'text', placeholder: 'Warranty, coupon, wait for sale?' },
                ],
                resources: [
                  res('Get the Best Value Every Time You Shop (video)', 'https://youtu.be/hFvwIjFfo_s', 'video'),
                ],
              }
            ),
          ],
          sheetPresets: [
            {
              label: 'Pre-fill Comparison Shopping Sheet (3 Sources)',
              targetPartId: 'pm-1c-2',
              mode: 'table',
              rows: [
                { source: 'Price Source 1', model: 'New', price: 0, notes: '' },
                { source: 'Price Source 2', model: 'New (with sale/coupon)', price: 0, notes: '' },
                { source: 'Alternative / Used Option', model: 'Used / Alternative', price: 0, notes: '' },
              ],
            },
          ],
        }),
        req(ID, 'pm-2', '2', 'Do the following:', 'multi_part', 2, {
          subRequirements: [
            sub(
              'pm-2a',
              '(a)',
              'Prepare a budget reflecting your expected income (allowance, gifts, wages), expenses, and savings for a period of 13 consecutive weeks.',
              'budget',
              {
                resources: [
                  res('How To Create a Budget for Beginners (video)', 'https://youtu.be/-cOjBanoNP0', 'video'),
                  res('Budgeting Basics (video)', 'https://youtu.be/vUMV-XUdpuM', 'video'),
                ],
              }
            ),
            sub('pm-2b', '(b)', 'Compare expected income with expected expenses.', 'long_text'),
            sub(
              'pm-2b-1',
              '(b)(1)',
              'If expenses exceed budget income, determine steps to balance your budget.',
              'long_text'
            ),
            sub(
              'pm-2b-2',
              '(b)(2)',
              'If income exceeds budget expenses, state how you would use the excess money (new goal, savings).',
              'long_text'
            ),
            sub(
              'pm-2c',
              '(c)',
              'Track and record your actual income, expenses, and savings for 13 consecutive weeks (the same 13-week period for which you budgeted). (You may use the forms provided in the Personal Management merit badge pamphlet, devise your own, or use a computer-generated version.) When complete, present the records showing the results to your counselor.',
              'table',
              {
                fields: [
                  { key: 'week', label: 'Week (1–13) & Dates', type: 'text', placeholder: 'Week 1' },
                  { key: 'income', label: 'Actual Income ($)', type: 'currency' },
                  { key: 'expenses', label: 'Actual Expenses ($)', type: 'currency' },
                  { key: 'savings', label: 'Actual Savings ($)', type: 'currency' },
                  { key: 'notes', label: 'Notes', type: 'text', placeholder: 'Variance or notes' },
                ],
              }
            ),
            sub(
              'pm-2d',
              '(d)',
              'Compare your budget with your actual income and expenses to understand when your budget worked and when it did not work. With your counselor, discuss what you might do differently the next time.',
              'long_text'
            ),
          ],
          sheetPresets: [
            {
              label: 'Pre-fill 13-Week Actuals Tracking Sheet',
              targetPartId: 'pm-2c',
              mode: 'table',
              rows: Array.from({ length: 13 }, (_, idx) => ({
                week: `Week ${idx + 1}`,
                income: 0,
                expenses: 0,
                savings: 0,
                notes: '',
              })),
            },
          ],
        }),
        req(ID, 'pm-3', '3', 'Discuss with your counselor FIVE of the following concepts:', 'multi_part', 3, {
          subRequirements: [
            sub('pm-3a', '(a)', 'The emotions you feel when you receive money.', 'long_text'),
            sub(
              'pm-3b',
              '(b)',
              'Your understanding of how the amount of money you have with you affects your spending habits.',
              'long_text'
            ),
            sub(
              'pm-3c',
              '(c)',
              "Your thoughts when you buy something new and your thoughts about the same item three months later. Explain the concept of buyer's remorse.",
              'long_text'
            ),
            sub('pm-3d', '(d)', 'How hunger affects you when shopping for food items (snacks, groceries).', 'long_text'),
            sub(
              'pm-3e',
              '(e)',
              'Your experience of an item you have purchased after seeing or hearing advertisements for it. Did the item work as well as advertised?',
              'long_text'
            ),
            sub('pm-3f', '(f)', 'Your understanding of what happens when you put money into a savings account.', 'long_text', {
              resources: [
                res('How To Choose the Right Savings Account (video)', 'https://youtu.be/sCiE4X_y1a0', 'video'),
              ],
            }),
            sub('pm-3g', '(g)', 'Charitable giving. Explain its purpose and your thoughts about it.', 'long_text', {
              resources: [res('What Is a Charity? (video)', 'https://youtu.be/PpEOk2botAo', 'video')],
            }),
            sub('pm-3h', '(h)', 'What you can do to better manage your money.', 'long_text', {
              resources: [res('Manage Money Effectively as a Teen (video)', 'https://youtu.be/SgQPzcb8Q-A', 'video')],
            }),
          ],
        }),
        req(ID, 'pm-4', '4', 'Explain the following to your counselor:', 'multi_part', 4, {
          subRequirements: [
            sub(
              'pm-4a',
              '(a)',
              'The differences between saving and investing, including reasons for using one over the other.',
              'long_text',
              {
                resources: [
                  res('Why Invest? (website)', 'https://www.wellsfargo.com/goals-investing/saving-vs-investing/', 'website'),
                  res('Saving vs Investing (video)', 'https://youtu.be/9tr_HxbAaU4', 'video'),
                ],
              }
            ),
            sub(
              'pm-4b',
              '(b)',
              'The concepts of return on investment and risk and how they are related.',
              'long_text',
              {
                resources: [res('Risk and Return (video)', 'https://youtu.be/acbV1-fErSI', 'video')],
              }
            ),
            sub('pm-4c', '(c)', 'The concepts of simple interest and compound interest.', 'long_text', {
              resources: [res('Simple vs Compound Interest (video)', 'https://youtu.be/lMVwYoiiV0w', 'video')],
            }),
            sub('pm-4d', '(d)', 'The concept of diversification in investing.', 'long_text', {
              resources: [res('What Is Diversification? (video)', 'https://youtu.be/MZchH0Ddzn8', 'video')],
            }),
            sub('pm-4e', '(e)', 'Why it is important to save and invest for retirement.', 'long_text', {
              resources: [res('Why Plan for Retirement? (video)', 'https://youtu.be/J9lTE95LPaA', 'video')],
            }),
          ],
        }),
        req(
          ID,
          'pm-5',
          '5',
          'Explain to your counselor what the following investments are and how each works:',
          'multi_part',
          5,
          {
            resources: [res('Every Type of Investment Explained (video)', 'https://youtu.be/i-To1GILOhA', 'video')],
            subRequirements: [
              sub('pm-5a', '(a)', 'Common stocks', 'long_text'),
              sub('pm-5b', '(b)', 'Mutual funds', 'long_text'),
              sub('pm-5c', '(c)', 'Life insurance', 'long_text'),
              sub('pm-5d', '(d)', 'A certificate of deposit (CD)', 'long_text'),
              sub('pm-5e', '(e)', 'A savings account', 'long_text'),
              sub('pm-5f', '(f)', 'A U.S. savings bond', 'long_text'),
            ],
          }
        ),
        req(
          ID,
          'pm-6',
          '6',
          'Explain to your counselor why people might purchase the following types of insurance and how they work:',
          'multi_part',
          6,
          {
            resources: [
              res(
                'Different Types of Insurance and Why You Need Them (website)',
                'https://www.allstate.com/resources/types-of-insurance',
                'website'
              ),
            ],
            subRequirements: [
              sub('pm-6a', '(a)', 'Automobile', 'long_text'),
              sub('pm-6b', '(b)', 'Health', 'long_text'),
              sub('pm-6c', '(c)', "Homeowner's/renter's", 'long_text'),
              sub('pm-6d', '(d)', 'Whole life and term life', 'long_text'),
            ],
          }
        ),
        req(ID, 'pm-7', '7', 'Explain to your counselor the following:', 'multi_part', 7, {
          subRequirements: [
            sub(
              'pm-7a',
              '(a)',
              'What a loan is, what interest is, and how the annual percentage rate (APR) measures the true cost of a loan',
              'long_text',
              {
                resources: [
                  res(
                    'What Is the Difference Between Interest and APR? (website)',
                    'https://www.investopedia.com/ask/answers/100314/what-difference-between-interest-and-apr.asp',
                    'website'
                  ),
                ],
              }
            ),
            sub('pm-7b', '(b)', 'The different ways to borrow money', 'long_text', {
              resources: [res('Borrowing Money (video)', 'https://www.prageru.com/videos/borrowing', 'video')],
            }),
            sub(
              'pm-7c',
              '(c)',
              'The differences between a charge card, debit card, and credit card, including the costs and pitfalls of using these financial tools, and why it is unwise to make only the minimum payment on your credit card',
              'long_text',
              {
                resources: [res('Credit Cards vs Debit Cards (video)', 'https://youtu.be/mllbYh0DFMc', 'video')],
              }
            ),
            sub(
              'pm-7d',
              '(d)',
              'Credit reports and how personal responsibility can affect your credit report',
              'long_text',
              {
                resources: [
                  res(
                    'Your Credit Score Explained (video)',
                    'https://www.britannica.com/video/explanation-credit-scores/-279958',
                    'video'
                  ),
                ],
              }
            ),
            sub('pm-7e', '(e)', 'Ways to reduce or eliminate debt.', 'long_text', {
              resources: [res('Easy Steps to Eliminate Debt (video)', 'https://youtu.be/CHiOBzqcMV8', 'video')],
            }),
          ],
        }),
        req(
          ID,
          'pm-8',
          '8',
          'Demonstrate to your counselor your understanding of time management by doing the following:',
          'multi_part',
          8,
          {
            resources: [res('Time Management for Teens (video)', 'https://youtu.be/CBEQxJK9Y6Q', 'video')],
            subRequirements: [
              sub(
                'pm-8a',
                '(a)',
                'Write a to-do list of tasks or activities, such as homework assignments, chores, and personal projects, that must be done in the coming week. List these in order of importance to you.',
                'table',
                {
                  fields: [
                    { key: 'rank', label: 'Importance Rank', type: 'text', placeholder: '1 (Highest)' },
                    { key: 'task', label: 'Task / Activity', type: 'text', placeholder: 'Homework, chore, project' },
                    { key: 'targetDay', label: 'Target Day', type: 'text', placeholder: 'Mon–Sun' },
                  ],
                  resources: [
                    res('Work Smart: How To Write a To-Do List (video)', 'https://youtu.be/fjjKuoeYP5A', 'video'),
                  ],
                }
              ),
              sub(
                'pm-8b',
                '(b)',
                'Make a seven-day calendar or schedule. Put in your set activities, such as school classes, sports practices or games, jobs or chores, and/or Scout or place of worship or club meetings, then plan when you will do all the tasks from your to-do list between your set activities.',
                'table',
                {
                  fields: [
                    { key: 'day', label: 'Day (1–7)', type: 'text', placeholder: 'Monday' },
                    { key: 'setActivities', label: 'Set Activities', type: 'text', placeholder: 'School, practice, Scout meeting' },
                    { key: 'plannedTasks', label: 'Planned To-Do Tasks & Times', type: 'text', placeholder: '4:30 PM - Homework' },
                  ],
                  resources: [
                    res('Master Time Management Tips for Teens (video)', 'https://youtu.be/OMcy0PD1jQc', 'video'),
                  ],
                }
              ),
              sub(
                'pm-8c',
                '(c)',
                "Follow the one-week schedule you planned. Keep a daily diary or journal during each of the seven days of this week's activities, writing down when you completed each of the tasks on your to-do list compared to when you scheduled them.",
                'table',
                {
                  fields: [
                    { key: 'day', label: 'Day (1–7)', type: 'text', placeholder: 'Monday' },
                    { key: 'task', label: 'Task Completed', type: 'text', placeholder: 'Task from to-do list' },
                    { key: 'comparison', label: 'Scheduled vs. Actual Completion Time', type: 'text', placeholder: 'Planned 4:30 PM / Done 5:00 PM' },
                  ],
                }
              ),
              sub(
                'pm-8d',
                '(d)',
                'With your counselor, review your to-do list, one-week schedule, and diary/journal to understand when your schedule worked and when it did not work. Discuss what you might do differently the next time.',
                'long_text'
              ),
            ],
            sheetPresets: [
              {
                label: 'Pre-fill 7-Day Calendar in (b)',
                targetPartId: 'pm-8b',
                mode: 'table',
                rows: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => ({
                  day,
                  setActivities: '',
                  plannedTasks: '',
                })),
              },
              {
                label: 'Pre-fill 7-Day Diary in (c)',
                targetPartId: 'pm-8c',
                mode: 'table',
                rows: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => ({
                  day,
                  task: '',
                  comparison: '',
                })),
              },
            ],
          }
        ),
        req(
          ID,
          'pm-9',
          '9',
          'Prepare a written project plan demonstrating the steps below, including the desired outcome. This is a project on paper, not a real-life project. Examples could include planning a camping trip, developing a community service project or a school or religious event, or creating an annual patrol plan with additional activities not already included in the troop annual plan. Discuss your completed project plan with your counselor.',
          'multi_part',
          9,
          {
            resources: [res('How To Create a Project Plan (video)', 'https://youtu.be/ntQ1Mx3GZwk', 'video')],
            subRequirements: [
              sub('pm-9a', '(a)', 'Define the project. What is your goal?', 'long_text'),
              sub(
                'pm-9b',
                '(b)',
                'Develop a timeline for your project that shows the steps you must take from beginning to completion.',
                'table',
                {
                  fields: [
                    { key: 'step', label: 'Step / Milestone', type: 'text', placeholder: 'e.g., Reserve campsite' },
                    { key: 'when', label: 'Target Date / Timeframe', type: 'text', placeholder: 'Week 1 / MM-DD' },
                    { key: 'owner', label: 'Notes / Owner', type: 'text', placeholder: 'Details' },
                  ],
                }
              ),
              sub('pm-9c', '(c)', 'Describe your project.', 'long_text'),
              sub(
                'pm-9d',
                '(d)',
                'Develop a list of resources. Identify how these resources will help you achieve your goal.',
                'table',
                {
                  fields: [
                    { key: 'resource', label: 'Resource / Equipment / People', type: 'text', placeholder: 'Item or support needed' },
                    { key: 'purpose', label: 'How It Helps Achieve Your Goal', type: 'text', placeholder: 'Role in project' },
                  ],
                }
              ),
              sub('pm-9e', '(e)', 'Develop a budget for your project.', 'table', {
                fields: [
                  { key: 'item', label: 'Budget Item / Category', type: 'text', placeholder: 'Supplies, permits, food' },
                  { key: 'cost', label: 'Estimated Cost ($)', type: 'currency' },
                  { key: 'notes', label: 'Notes', type: 'text', placeholder: 'Funding / quantity' },
                ],
              }),
            ],
          }
        ),
        req(ID, 'pm-10', '10', 'Do the following:', 'multi_part', 10, {
          subRequirements: [
            sub(
              'pm-10a',
              '(a)',
              'Choose a career you might want to enter after high school or college graduation. Discuss with your counselor the needed qualifications, education, skills, and experience.',
              'long_text',
              {
                resources: [
                  res('Explore Career Possibilities (website)', 'https://bigfuture.collegeboard.org/explore-careers', 'website'),
                  res('Career Search: Pursuing Passion (video)', 'https://youtu.be/dMe69L-v4pI', 'video'),
                  res(
                    'The Cost of Education Careers and Education (video)',
                    'https://youtu.be/9TtKUydRfDM',
                    'video'
                  ),
                  res(
                    '10 Ways To Pay for College (website)',
                    'https://career.cornell.edu/blog/2025/03/05/10-ways-to-pay-for-college-scholarships-grants-and-more/',
                    'website'
                  ),
                ],
              }
            ),
            sub(
              'pm-10b',
              '(b)',
              'Explain to your counselor what the associated costs might be to pursue this career, such as tuition, school or training supplies, and room and board. Explain how you could prepare for these costs and how you might make up for any shortfall.',
              'long_text'
            ),
            sub(
              'pm-10b-sheet',
              '(b) (Cost Sheet)',
              'Optional breakdown sheet of tuition, supplies, room and board, and funding plan:',
              'table',
              {
                fields: [
                  { key: 'expense', label: 'Education / Training Expense', type: 'text', placeholder: 'Tuition, Supplies, Room & Board' },
                  { key: 'amount', label: 'Estimated Cost ($)', type: 'currency' },
                  { key: 'funding', label: 'How You Will Prepare / Cover Shortfall', type: 'text', placeholder: 'Savings, scholarships, work' },
                ],
              }
            ),
          ],
          sheetPresets: [
            {
              label: 'Pre-fill Career Cost Breakdown Sheet',
              targetPartId: 'pm-10b-sheet',
              mode: 'table',
              rows: [
                { expense: 'Tuition & Fees', amount: 0, funding: '' },
                { expense: 'Books & Training Supplies', amount: 0, funding: '' },
                { expense: 'Room & Board', amount: 0, funding: '' },
              ],
            },
          ],
        }),
      ],
    },
  },
};

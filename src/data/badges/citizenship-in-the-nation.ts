import { BadgeDefinition } from '../../types/badge';
import { req, res, sub } from './helpers';

const ID = 'citizenship-in-the-nation';

export const CITIZENSHIP_IN_THE_NATION: BadgeDefinition = {
  id: ID,
  name: 'Citizenship in the Nation',
  slug: ID,
  imageUrl: `emblem:${ID}`,
  description:
    'Explore the U.S. Constitution, Preamble, three branches of government, historic speeches, national landmarks, and civic engagement.',
  isEagleRequired: true,
  category: 'Eagle Required',
  officialPageUrl: 'https://www.scouting.org/merit-badges/citizenship-in-the-nation/',
  digitalResourceGuideUrl:
    'https://www.scouting.org/skills/merit-badges/digital-resource-guides/citizenship-nation/',
  pamphletPdfUrl:
    'https://filestore.scouting.org/filestore/Merit_Badge_ReqandRes/Pamphlets/Citizenship%20in%20the%20Nation.pdf',
  scoutShopUrl: 'https://www.scoutshop.org/',
  activeVersion: '2026',
  versions: {
    '2026': {
      versionId: '2026',
      effectiveDate: '2026-01-01',
      sourceUrl: 'https://www.scouting.org/merit-badges/citizenship-in-the-nation/',
      sourceLabel: 'Scouting.org Official Citizenship in the Nation Requirements',
      lastVerified: '2026-12-01',
      requirements: [
        req(
          ID,
          'cit-nat-1',
          '1',
          'What is the Constitution of the United States? What does the Constitution do? What principles does it reflect? Why is it important to have a Constitution?',
          'long_text',
          1,
          {
            resources: [
              res('Creating the Constitution (video)', 'https://vimeo.com/1157341979/58d0d206c3?fl=pl&fe=vl', 'video'),
              res('What Is Federalism? | Things Explained (video)', 'https://youtu.be/vHm_b7QOc7U', 'video'),
              res('Walkthrough of the Constitution | Constitution 101 (video)', 'https://youtu.be/XfS-bZ69p0E', 'video'),
              res('The Bill of Rights (video)', 'https://youtu.be/R2h8CrX84Eo', 'video'),
            ],
          }
        ),
        req(
          ID,
          'cit-nat-2',
          '2',
          'List the six purposes for creating the United States Constitution set forth in the Preamble to the Constitution. How do these purposes affect your family and community?',
          'multi_part',
          2,
          {
            resources: [
              res('What Does the Preamble Actually Mean? (video)', 'https://youtu.be/eLQ3ZEnchB4', 'video'),
              res('What Is Ratification? (video)', 'https://youtu.be/nXh2lEk2XNs', 'video'),
            ],
            subRequirements: [
              sub(
                'cit-nat-2-table',
                '2 (Preamble Sheet)',
                'List the six purposes set forth in the Preamble and how each affects your family and community:',
                'table',
                {
                  fields: [
                    { key: 'purpose', label: 'Preamble Purpose (1–6)', type: 'text', placeholder: 'e.g., Form a more perfect Union' },
                    { key: 'impact', label: 'How It Affects My Family & Community', type: 'text', placeholder: 'Explain real-world impact' },
                  ],
                }
              ),
              sub(
                'cit-nat-2-notes',
                '2 (Summary)',
                'Overall reflection on how these six purposes affect your family and community:',
                'long_text'
              ),
            ],
            sheetPresets: [
              {
                label: 'Pre-fill 6 Preamble Purposes Sheet',
                targetPartId: 'cit-nat-2-table',
                mode: 'table',
                rows: [
                  { purpose: '1. Form a more perfect Union', impact: '' },
                  { purpose: '2. Establish Justice', impact: '' },
                  { purpose: '3. Insure domestic Tranquility', impact: '' },
                  { purpose: '4. Provide for the common defence', impact: '' },
                  { purpose: '5. Promote the general Welfare', impact: '' },
                  { purpose: '6. Secure the Blessings of Liberty to ourselves and our Posterity', impact: '' },
                ],
              },
            ],
          }
        ),
        req(
          ID,
          'cit-nat-3',
          '3',
          'List the three branches of the United States government. Explain:',
          'multi_part',
          3,
          {
            subRequirements: [
              sub('cit-nat-3a', '(a)', 'The function of each branch of government', 'table', {
                fields: [
                  { key: 'branch', label: 'Branch of Government', type: 'text', placeholder: 'Legislative / Executive / Judicial' },
                  { key: 'function', label: 'Function & Constitutional Powers', type: 'text', placeholder: 'Describe role and powers' },
                ],
                resources: [
                  res('What Is the Legislative Branch of the U.S. Government? (video)', 'https://youtu.be/hltv8-nzcUc', 'video'),
                  res('US Senate (website)', 'https://www.senate.gov/', 'website'),
                  res('US House of Representatives (website)', 'https://www.house.gov/', 'website'),
                  res('What Is the Executive Branch of the U.S. Government? (video)', 'https://youtu.be/BWR2p9j9hWo', 'video'),
                  res('What Is Veto Power? (video)', 'https://youtu.be/n_3cBWrC5n8', 'video'),
                  res('What Is the Judicial Branch of the U.S. Government? (video)', 'https://youtu.be/9giPmCWnepU', 'video'),
                  res('Supreme Court of the United States (website)', 'https://www.supremecourt.gov/', 'website'),
                  res('The US Court System Explained (video)', 'https://youtu.be/8Zpe046BxQw', 'video'),
                ],
              }),
              sub('cit-nat-3b', '(b)', 'Why it is important to divide powers among different branches', 'long_text', {
                resources: [res('The Separation of Powers (video)', 'https://youtu.be/TAqAvKnheSk', 'video')],
              }),
              sub('cit-nat-3c', '(c)', 'How each branch checks and balances the others', 'table', {
                fields: [
                  { key: 'branch', label: 'Branch', type: 'text', placeholder: 'Legislative / Executive / Judicial' },
                  { key: 'checks', label: 'How It Checks & Balances the Others', type: 'text', placeholder: 'e.g., Veto, override, judicial review' },
                ],
                resources: [
                  res('Checks and Balances/Separation of Powers Explained (video)', 'https://youtu.be/JaYA3cLPMc4', 'video'),
                ],
              }),
              sub('cit-nat-3d', '(d)', 'How citizens can be involved in each branch of government', 'table', {
                fields: [
                  { key: 'branch', label: 'Branch', type: 'text', placeholder: 'Legislative / Executive / Judicial' },
                  { key: 'involvement', label: 'How Citizens Can Be Involved', type: 'text', placeholder: 'e.g., Voting, contacting reps, jury duty' },
                ],
                resources: [
                  res('Political Participation and Elections (video)', 'https://youtu.be/R8yrjKj4cP0', 'video'),
                  res('The Duties and Responsibilities of Citizens (video)', 'https://youtu.be/a2-QL59pVRo', 'video'),
                  res('YMCA Youth Conference on National Affairs (website)', 'https://ymcacona.org/', 'website'),
                  res('NextGen America (website)', 'https://nextgenamerica.org/who-we-are/', 'website'),
                  res('National Youth Rights Association (website)', 'https://www.youthrights.org/about/our-movement/', 'website'),
                ],
              }),
            ],
            sheetPresets: [
              {
                label: 'Pre-fill 3 Branches in (a) Function Sheet',
                targetPartId: 'cit-nat-3a',
                mode: 'table',
                rows: [
                  { branch: 'Legislative Branch (Congress)', function: '' },
                  { branch: 'Executive Branch (President & Cabinet)', function: '' },
                  { branch: 'Judicial Branch (Supreme Court & Federal Courts)', function: '' },
                ],
              },
              {
                label: 'Pre-fill 3 Branches in (c) Checks & Balances',
                targetPartId: 'cit-nat-3c',
                mode: 'table',
                rows: [
                  { branch: 'Legislative Branch', checks: '' },
                  { branch: 'Executive Branch', checks: '' },
                  { branch: 'Judicial Branch', checks: '' },
                ],
              },
              {
                label: 'Pre-fill 3 Branches in (d) Citizen Involvement',
                targetPartId: 'cit-nat-3d',
                mode: 'table',
                rows: [
                  { branch: 'Legislative Branch', involvement: '' },
                  { branch: 'Executive Branch', involvement: '' },
                  { branch: 'Judicial Branch', involvement: '' },
                ],
              },
            ],
          }
        ),
        req(ID, 'cit-nat-4', '4', 'Discuss the importance of:', 'multi_part', 4, {
          subRequirements: [
            sub('cit-nat-4a', '(a)', 'Declaration of Independence', 'long_text', {
              resources: [res('The Declaration of Independence (video)', 'https://youtu.be/faa5YMquv_8', 'video')],
            }),
            sub(
              'cit-nat-4b',
              '(b)',
              'Bill of Rights (the first 10 Amendments to the Constitution) and the 14th Amendment',
              'long_text',
              {
                resources: [
                  res('A 3-Minute Guide to the Bill of Rights (video)', 'https://youtu.be/yYEfLm5dLMQ', 'video'),
                  res('The 14th Amendment (video)', 'https://youtu.be/ftoroDlR4Ss', 'video'),
                ],
              }
            ),
            sub('cit-nat-4c', '(c)', 'E Pluribus Unum, the traditional United States motto', 'long_text', {
              resources: [res('What Does E Pluribus Unum Actually Mean? (video)', 'https://youtu.be/ki23hxGovao', 'video')],
            }),
          ],
        }),
        req(
          ID,
          'cit-nat-5',
          '5',
          'Watch the national evening news for five days in a row or read the main stories in a national media organization (e.g., a newspaper or news website) for five days in a row. Discuss the national issues that you learned about with your counselor. Choose one issue and explain how it affects you, your family, and community.',
          'multi_part',
          5,
          {
            resources: [
              res(
                'Tracking Planner (PDF)',
                'https://filestore.scouting.org/filestore/Merit_Badge_ReqandRes/Requirement%20Resources/Citizenship%20in%20the%20Nation/Media%20Tracking%20Planner.docx',
                'pdf'
              ),
              res('Factbot (website)', 'https://www.snopes.com/factbot/', 'website'),
              res('FactCheck (website)', 'https://www.factcheck.org/', 'website'),
              res('AP News (website)', 'https://apnews.com/', 'website'),
              res('Politifact (website)', 'https://www.politifact.com/', 'website'),
            ],
            subRequirements: [
              sub('cit-nat-5-log', '5 (5-Day News Sheet)', 'Five-day national news tracking log:', 'table', {
                fields: [
                  { key: 'day', label: 'Day & Date', type: 'text', placeholder: 'Day 1 - MM/DD' },
                  { key: 'source', label: 'News Program / Outlet', type: 'text', placeholder: 'e.g., AP News / Evening News' },
                  { key: 'issues', label: 'National Issues Covered', type: 'text', placeholder: 'Key national stories' },
                ],
              }),
              sub(
                'cit-nat-5-impact',
                '5 (Chosen Issue Impact)',
                'Choose one issue and explain how it affects you, your family, and community:',
                'long_text'
              ),
            ],
            sheetPresets: [
              {
                label: 'Pre-fill 5-Day News Tracking Sheet',
                targetPartId: 'cit-nat-5-log',
                mode: 'table',
                rows: [
                  { day: 'Day 1', source: '', issues: '' },
                  { day: 'Day 2', source: '', issues: '' },
                  { day: 'Day 3', source: '', issues: '' },
                  { day: 'Day 4', source: '', issues: '' },
                  { day: 'Day 5', source: '', issues: '' },
                ],
              },
            ],
          }
        ),
        req(
          ID,
          'cit-nat-6',
          '6',
          "With your counselor's approval, choose a speech of national historical importance. Explain:",
          'multi_part',
          6,
          {
            resources: [
              res('I Have a Dream Speech by Martin Luther King Jr. (video)', 'https://youtu.be/vP4iY1TtS3s', 'video'),
              res(
                'President Franklin D. Roosevelt Declares War on Japan Speech (video)',
                'https://youtu.be/lK8gYGg0dkE',
                'video'
              ),
              res(
                '"Tear Down This Wall" Reagan Speech June 12 1987 (video)',
                'https://youtu.be/uSHGXVBA17A',
                'video'
              ),
              res("Explore the World's Knowledge, Cultures, and Ideas (video)", 'https://www.jstor.org/', 'video'),
              res('American Rhetoric (website)', 'https://www.americanrhetoric.com/', 'website'),
              res('Top 100 Speeches (website)', 'https://www.americanrhetoric.com/top100speechesall.html', 'website'),
            ],
            subRequirements: [
              sub('cit-nat-6a', '(a)', 'Who the author was', 'short_text'),
              sub('cit-nat-6b', '(b)', 'What the historical context was', 'long_text'),
              sub('cit-nat-6c', '(c)', 'What difficulties the nation faced that the author wished to discuss', 'long_text'),
              sub('cit-nat-6d', '(d)', 'What the author said', 'long_text'),
              sub('cit-nat-6e', '(e)', "Why the speech is important to the nation's history", 'long_text'),
              sub(
                'cit-nat-6f',
                '(f)',
                'Choose a sentence or two from the speech that has significant meaning to you, and tell your counselor why.',
                'long_text'
              ),
            ],
          }
        ),
        req(ID, 'cit-nat-7', '7', 'Do TWO of the following:', 'multi_part', 7, {
          subRequirements: [
            sub(
              'cit-nat-7a',
              '(a)',
              'Visit a place that is listed as a National Historic Landmark or that is on the National Register of Historic Places. Tell your counselor what you learned about the landmark or site and what you found interesting about it.',
              'long_text',
              {
                resources: [
                  res(
                    "America's National Parks National Passport Program (website)",
                    'https://americasnationalparks.org/passport-to-your-national-parks/',
                    'website'
                  ),
                  res('National Park Service (website)', 'https://www.nps.gov/index.htm', 'website'),
                  res('National Archives (website)', 'https://www.archives.gov/', 'website'),
                  res('Does Historical Preservation Even Matter? (video)', 'https://youtu.be/POC5G1gWBC0', 'video'),
                  res(
                    'Museum of the American Revolution - Virtual Museum Tour (website)',
                    'https://www.amrevmuseum.org/virtual-museum-tour?utm_source=chatgpt.com',
                    'website'
                  ),
                ],
              }
            ),
            sub(
              'cit-nat-7b',
              '(b)',
              'Tour your state capitol building or the U.S. Capitol. Tell your counselor what you learned about the capitol, its function, and the history.',
              'long_text',
              {
                resources: [
                  res(
                    "Capital Curiosities: Exploring Why State Capitals Aren't Always the Biggest Cities (video)",
                    'https://youtu.be/iqz0RoNoRhE',
                    'video'
                  ),
                  res(
                    'Live, Virtual US Capital Tour (website)',
                    'https://www.visitthecapitol.gov/live-virtual-capitol-tour',
                    'website'
                  ),
                ],
              }
            ),
            sub(
              'cit-nat-7c',
              '(c)',
              'Tour a federal facility. Explain to your counselor what you saw and what you learned about its function in the local community and how it serves this nation.',
              'long_text'
            ),
            sub(
              'cit-nat-7d',
              '(d)',
              "Choose a United States national monument that interests you. Using books, brochures, the internet (with your parent or guardian's permission), and other resources, find out more about the monument. Tell your counselor what you learned, and explain why the monument is important to this country's citizens.",
              'long_text',
              {
                resources: [
                  res('US Senate (website)', 'https://www.senate.gov/senators/senators-contact.htm', 'website'),
                  res('GovTrack (website)', 'https://www.govtrack.us/', 'website'),
                  res('USA.gov (website)', 'https://www.usa.gov/elected-officials', 'website'),
                  res('Common Cause (website)', 'https://www.commoncause.org/find-your-representative/', 'website'),
                  res(
                    'US House of Representatives (website)',
                    'https://www.house.gov/representatives/find-your-representative',
                    'website'
                  ),
                ],
              }
            ),
          ],
        }),
        req(
          ID,
          'cit-nat-8',
          '8',
          'Name your representatives in the United States Congress. Write to your representative in Congress explaining your views on a national issue. Show your correspondence, along with any response you receive, to your counselor.',
          'multi_part',
          8,
          {
            subRequirements: [
              sub('cit-nat-8-reps', '8 (Congressional Representatives)', 'Your U.S. Senators and U.S. Representative:', 'table', {
                fields: [
                  { key: 'office', label: 'Office', type: 'text', placeholder: 'U.S. Senator / U.S. Representative' },
                  { key: 'name', label: 'Name & District/State', type: 'text', placeholder: 'Full name' },
                  { key: 'dateSent', label: 'Date Letter Sent', type: 'date' },
                ],
              }),
              sub(
                'cit-nat-8-letter',
                '8 (Letter & Response)',
                'Your letter explaining your views on a national issue and any response received:',
                'long_text'
              ),
              sub(
                'cit-nat-8-files',
                '8 (Correspondence Attachments)',
                'Upload copies/screenshots of your correspondence and response:',
                'multi_photo'
              ),
            ],
            sheetPresets: [
              {
                label: 'Pre-fill 3 Congressional Offices',
                targetPartId: 'cit-nat-8-reps',
                mode: 'table',
                rows: [
                  { office: 'U.S. Senator 1', name: '', dateSent: '' },
                  { office: 'U.S. Senator 2', name: '', dateSent: '' },
                  { office: 'U.S. House Representative', name: '', dateSent: '' },
                ],
              },
            ],
          }
        ),
      ],
    },
  },
};

import { BadgeDefinition } from '../../types/badge';
import { req, res, sub } from './helpers';

const ID = 'citizenship-in-the-world';

export const CITIZENSHIP_IN_THE_WORLD: BadgeDefinition = {
  id: ID,
  name: 'Citizenship in the World',
  slug: ID,
  imageUrl: `emblem:${ID}`,
  description:
    'Examine global citizenship, comparative governments, international law, trade, diplomacy, and international organizations.',
  isEagleRequired: true,
  category: 'Eagle Required',
  officialPageUrl: 'https://www.scouting.org/merit-badges/citizenship-in-the-world/',
  digitalResourceGuideUrl:
    'https://www.scouting.org/skills/merit-badges/digital-resource-guides/citizenship-in-the-world/',
  pamphletPdfUrl:
    'https://filestore.scouting.org/filestore/Merit_Badge_ReqandRes/Pamphlets/Citizenship%20in%20the%20World.pdf',
  scoutShopUrl: 'https://www.scoutshop.org/',
  activeVersion: '2026',
  versions: {
    '2026': {
      versionId: '2026',
      effectiveDate: '2026-01-01',
      sourceUrl: 'https://www.scouting.org/merit-badges/citizenship-in-the-world/',
      sourceLabel: 'Scouting.org Official Citizenship in the World Requirements',
      lastVerified: '2026-12-01',
      requirements: [
        req(
          ID,
          'cit-world-1',
          '1',
          'Explain what citizenship in the world means to you and what you think it takes to be a good world citizen.',
          'long_text',
          1,
          {
            resources: [
              res('What Does It Mean To Be a Global Citizen? (video)', 'https://youtu.be/gfZgtP7VGGg', 'video'),
              res('What Is Global Citizenship? (video)', 'https://youtu.be/IH8AmE6mV9k', 'video'),
            ],
          }
        ),
        req(
          ID,
          'cit-world-2',
          '2',
          'Explain how one becomes a citizen in the United States, and explain the rights, duties, and obligations of U.S. citizenship. Discuss the similarities and differences between the rights, duties, and obligations of U.S. citizens and the citizens of two other countries.',
          'multi_part',
          2,
          {
            resources: [
              res('What Is Citizenship? (video)', 'https://youtu.be/JVXQvJvfuGw', 'video'),
              res('A Guide to the Bill of Rights (video)', 'https://youtu.be/yYEfLm5dLMQ', 'video'),
              res('Duties and Obligations of Being a Filipino Citizen (video)', 'https://youtu.be/TYtsc07PiLQ', 'video'),
              res('Fundamental Duties as a Citizen of India (video)', 'https://youtu.be/fxnVVftKrhI', 'video'),
            ],
            subRequirements: [
              sub(
                'cit-world-2-us',
                '2 (U.S. Citizenship)',
                'How one becomes a citizen in the United States, and the rights, duties, and obligations of U.S. citizenship:',
                'long_text'
              ),
              sub(
                'cit-world-2-compare',
                '2 (3-Country Comparison Sheet)',
                'Compare rights, duties, and obligations of U.S. citizens and the citizens of two other countries:',
                'table',
                {
                  fields: [
                    { key: 'country', label: 'Country', type: 'text', placeholder: 'United States / Country 2 / Country 3' },
                    { key: 'rights', label: 'Key Rights', type: 'text', placeholder: 'Constitutional / legal rights' },
                    { key: 'duties', label: 'Duties & Obligations', type: 'text', placeholder: 'Taxes, jury duty, voting, service' },
                    { key: 'comparison', label: 'Similarities & Differences', type: 'text', placeholder: 'Compare with U.S.' },
                  ],
                }
              ),
            ],
            sheetPresets: [
              {
                label: 'Pre-fill 3-Country Comparison Sheet',
                targetPartId: 'cit-world-2-compare',
                mode: 'table',
                rows: [
                  { country: 'United States', rights: '', duties: '', comparison: 'Baseline' },
                  { country: 'Country 2', rights: '', duties: '', comparison: '' },
                  { country: 'Country 3', rights: '', duties: '', comparison: '' },
                ],
              },
            ],
          }
        ),
        req(ID, 'cit-world-3', '3', 'Do the following:', 'multi_part', 3, {
          subRequirements: [
            sub(
              'cit-world-3a',
              '(a)',
              "Pick a current world event. In relation to this current event, discuss with your counselor how a country's national interest and its relationship with other countries might affect areas such as its security, its economy, its values, and the health of its citizens.",
              'long_text',
              {
                resources: [
                  res('National Interest in International Relations (video)', 'https://youtu.be/geCF1K76nEs', 'video'),
                ],
              }
            ),
            sub(
              'cit-world-3b',
              '(b)',
              'Select a foreign country and discuss with your counselor how its geography, natural resources, and climate influence its economy and its global partnerships with other countries.',
              'long_text',
              {
                resources: [
                  res('Resource Transitions (website)', 'https://resourcetrade.earth', 'website'),
                  res('The Observatory of Economic Complexity (OEC) (website)', 'https://oec.world/en', 'website'),
                  res(
                    'USGS Geospatial Data Sources (website)',
                    'https://www.usgs.gov/educational-resources/usgs-geospatial-data-sources',
                    'website'
                  ),
                ],
              }
            ),
          ],
        }),
        req(ID, 'cit-world-4', '4', 'Do TWO of the following:', 'multi_part', 4, {
          subRequirements: [
            sub(
              'cit-world-4a',
              '(a)',
              'Explain international law and how it differs from national law. Explain the role of international law and how international law can be used as a tool for conflict resolution.',
              'long_text',
              {
                resources: [
                  res('National Law vs International Law (video)', 'https://youtu.be/-VSD2d35ijI', 'video'),
                  res('What Are Treaties and How Do They Work? (video)', 'https://youtu.be/C9m6IQX87G4', 'video'),
                  res('Why Do We Need International Law? (video)', 'https://youtu.be/ePV1J48cGYI', 'video'),
                ],
              }
            ),
            sub(
              'cit-world-4b',
              '(b)',
              "Using resources such as major daily newspapers, the internet (with your parent or guardian's permission), and news magazines, observe a current issue that involves international trade, foreign exchange, balance of payments, tariffs, and free trade. Explain what you have learned. Include in your discussion an explanation of why countries must cooperate in order for world trade and global competition to thrive.",
              'long_text',
              {
                resources: [
                  res('Free Trade Agreement (video)', 'https://youtu.be/1hY8OhTH6ag', 'video'),
                  res('What Is Free Trade? (video)', 'https://youtu.be/UGLPiyeQVxU', 'video'),
                  res('Balance of Payments & Foreign Reserves Explained (video)', 'https://youtu.be/QrAwFXiwPnQ', 'video'),
                  res('What Is Currency? Exchange Rates (video)', 'https://youtu.be/98U_Vb8rQfs', 'video'),
                  res('Free Trade and Protectionism (video)', 'https://youtu.be/_tmPnH-JkNg', 'video'),
                ],
              }
            ),
            sub(
              'cit-world-4c',
              '(c)',
              'Select TWO of the following organizations and describe their role in the world.',
              'long_text'
            ),
            sub('cit-world-4c-1', '(c)(1)', "United Nations and United Nations Children's Fund (UNICEF)", 'long_text', {
              resources: [
                res('What Is the United Nations? (video)', 'https://youtu.be/Ttoad811t88', 'video'),
                res('What Is UNICEF? (video)', 'https://youtu.be/cx0QyKoyU6A', 'video'),
              ],
            }),
            sub('cit-world-4c-2', '(c)(2)', 'International Court of Justice (The World Court)', 'long_text', {
              resources: [
                res('What Is the International Court of Justice? (video)', 'https://youtu.be/kJKgYZfeMkE', 'video'),
                res('International Court of Justice (website)', 'https://www.icj-cij.org/home', 'website'),
              ],
            }),
            sub('cit-world-4c-3', '(c)(3)', 'International Criminal Police Organization (Interpol)', 'long_text', {
              resources: [
                res('What Is The INTERPOL? (video)', 'https://youtu.be/nQ1iFMlw0KI', 'video'),
                res('INTERPOL (website)', 'https://www.interpol.int/', 'website'),
              ],
            }),
            sub('cit-world-4c-4', '(c)(4)', 'World Organization of the Scout Movement', 'long_text', {
              resources: [
                res('World Organization Scout Movement (WOSM) (video)', 'https://youtu.be/EEyM_ChN1yM', 'video'),
                res('World Scouting (website)', 'https://www.scout.org/', 'website'),
              ],
            }),
            sub('cit-world-4c-5', '(c)(5)', 'World Health Organization (WHO)', 'long_text', {
              resources: [
                res('The WHO Explained (video)', 'https://youtu.be/qhvx5oxbYn0', 'video'),
                res('World Health Organization (WHO) (website)', 'https://www.who.int/', 'website'),
              ],
            }),
            sub('cit-world-4c-6', '(c)(6)', 'Amnesty International', 'long_text', {
              resources: [
                res('What Does Amnesty International Do? (video)', 'https://youtu.be/xLIndY8JuNk', 'video'),
                res('Amnesty International (website)', 'https://www.amnesty.org/en/', 'website'),
              ],
            }),
            sub(
              'cit-world-4c-7',
              '(c)(7)',
              'International Federation of Red Cross and Red Crescent Societies (IFRC)',
              'long_text',
              {
                resources: [
                  res(
                    'Together We Are the International Federation of Red Cross and Red Crescent Societies (video)',
                    'https://youtu.be/ReE835-d8vk',
                    'video'
                  ),
                  res('IFRC (website)', 'https://www.ifrc.org/', 'website'),
                ],
              }
            ),
            sub('cit-world-4c-8', '(c)(8)', 'Cooperative for American Relief Everywhere (CARE)', 'long_text', {
              resources: [
                res('CARE International (video)', 'https://youtu.be/MfRlqpKo_t0', 'video'),
                res('CARE International (website)', 'https://www.care.org/', 'website'),
              ],
            }),
            sub('cit-world-4c-9', '(c)(9)', 'European Union', 'long_text', {
              resources: [
                res('What Is the European Union? (video)', 'https://youtu.be/8G1cds52Ko0', 'video'),
                res('European Union (website)', 'https://european-union.europa.eu/index_en', 'website'),
              ],
            }),
          ],
        }),
        req(ID, 'cit-world-5', '5', 'Do the following:', 'multi_part', 5, {
          subRequirements: [
            sub(
              'cit-world-5a',
              '(a)',
              'Discuss the differences between constitutional and nonconstitutional governments.',
              'long_text',
              {
                resources: [
                  res(
                    'Constitutional vs Nonconstitutional Governments (website)',
                    'https://difbetween.com/constitutional-vs-nonconstitutional-governments.p15758/',
                    'website'
                  ),
                ],
              }
            ),
            sub(
              'cit-world-5b',
              '(b)',
              'Name at least five different types of governments currently in power in the world.',
              'table',
              {
                fields: [
                  { key: 'govType', label: 'Type of Government (1–5)', type: 'text', placeholder: 'e.g., Constitutional Republic' },
                  { key: 'characteristics', label: 'How It Works', type: 'text', placeholder: 'How leaders are chosen & power is held' },
                  { key: 'countries', label: 'Countries Using This Form', type: 'text', placeholder: 'Countries shown on map' },
                ],
                resources: [
                  res(
                    'Types of Government Around the World: Country Comparison (website)',
                    'https://worldostats.com/politics/government-type-by-country/',
                    'website'
                  ),
                ],
              }
            ),
            sub(
              'cit-world-5c',
              '(c)',
              'Show on a world map countries that use each of these five different forms of government.',
              'multi_photo',
              {
                resources: [
                  res('World Maps (website)', 'https://worldmapblank.com/pages/free-maps', 'website'),
                  res('Political World Maps (website)', 'https://freeworldmaps.net/political.html', 'website'),
                ],
              }
            ),
          ],
          sheetPresets: [
            {
              label: 'Pre-fill 5 Government Types Sheet',
              targetPartId: 'cit-world-5b',
              mode: 'table',
              rows: [
                { govType: '1. ', characteristics: '', countries: '' },
                { govType: '2. ', characteristics: '', countries: '' },
                { govType: '3. ', characteristics: '', countries: '' },
                { govType: '4. ', characteristics: '', countries: '' },
                { govType: '5. ', characteristics: '', countries: '' },
              ],
            },
          ],
        }),
        req(ID, 'cit-world-6', '6', 'Do the following:', 'multi_part', 6, {
          subRequirements: [
            sub(
              'cit-world-6a',
              '(a)',
              'Explain how a government is represented abroad and how the United States government is accredited to international organizations.',
              'long_text',
              {
                resources: [
                  res('What Is the State Department? (video)', 'https://youtu.be/3kDp6mT1ioE', 'video'),
                  res('What Are Embassies, Consulates, and Missions? (video)', 'https://youtu.be/bOs5H39dlRA', 'video'),
                ],
              }
            ),
            sub(
              'cit-world-6b',
              '(b)',
              'Describe the roles of the following in the conduct of foreign relations: ambassador, consul, Bureau of Global Public Affairs, United States and Foreign Commercial Service.',
              'table',
              {
                fields: [
                  { key: 'role', label: 'Diplomatic Role / Office', type: 'text', placeholder: 'Ambassador, Consul, etc.' },
                  { key: 'description', label: 'Role in Foreign Relations', type: 'text', placeholder: 'Responsibilities & purpose' },
                ],
                resources: [
                  res('What Is Diplomacy and How Does It Work? (video)', 'https://youtu.be/LdKFN1g62PM', 'video'),
                  res(
                    'Ambassadors: An Overview of the Role and Responsibilities of Diplomatic Representatives (video)',
                    'https://youtu.be/XJAeLeBW6l8',
                    'video'
                  ),
                  res('Export With the US Commercial Service (video)', 'https://youtu.be/pRRsmcWtpt4', 'video'),
                  res('What Is a U.S. Consulate? (website)', 'https://diplomacy.state.gov/what-is-a-u-s-consulate/', 'website'),
                ],
              }
            ),
            sub('cit-world-6c', '(c)', 'Explain the purpose of a passport and visa for international travel.', 'long_text', {
              resources: [
                res(
                  'Becoming a U.S. Citizen: An Overview of the Naturalization Process (video)',
                  'https://youtu.be/gDOXgWtCQxY',
                  'video'
                ),
                res(
                  'What Is the Process for Obtaining a Permanent Residency in the US? (video)',
                  'https://youtube.com/shorts/Pmu0NXzj-Fo',
                  'video'
                ),
                res('Research Your Destination (video)', 'https://youtu.be/YYRkAcJrDXI', 'video'),
              ],
            }),
          ],
          sheetPresets: [
            {
              label: 'Pre-fill 4 Foreign Relations Roles Sheet',
              targetPartId: 'cit-world-6b',
              mode: 'table',
              rows: [
                { role: 'Ambassador', description: '' },
                { role: 'Consul', description: '' },
                { role: 'Bureau of Global Public Affairs', description: '' },
                { role: 'United States and Foreign Commercial Service', description: '' },
              ],
            },
          ],
        }),
        req(
          ID,
          'cit-world-7',
          '7',
          "Do TWO of the following (with your parent or guardian's permission) and share with your counselor what you have learned:",
          'multi_part',
          7,
          {
            subRequirements: [
              sub(
                'cit-world-7a',
                '(a)',
                'Visit the website of the U.S. State Department. Learn more about an issue you find interesting that is discussed on this website.',
                'long_text',
                {
                  resources: [
                    res('What Does the State Department Do? (video)', 'https://youtu.be/jJH1d0hG-RQ', 'video'),
                    res('USA.gov (website)', 'https://www.usa.gov/', 'website'),
                  ],
                }
              ),
              sub(
                'cit-world-7b',
                '(b)',
                'Visit the website of an international news organization or foreign government, OR examine a foreign newspaper available at your local library, bookstore, or newsstand. Find a news story about a human right realized in the United States that is not recognized in another country.',
                'long_text',
                {
                  resources: [
                    res('Human Rights (video)', 'https://youtu.be/ew993Wdc0zo', 'video'),
                    res('Reuters (website)', 'https://www.reuters.com/', 'website'),
                    res('The New York Times World News (website)', 'https://www.nytimes.com/section/world', 'website'),
                  ],
                }
              ),
              sub(
                'cit-world-7c',
                '(c)',
                'Visit with a student or Scout from another country and discuss the typical values, holidays, ethnic foods, and traditions practiced or enjoyed there.',
                'long_text',
                {
                  resources: [
                    res('Japanese Health & Culture | Japan Food (video)', 'https://youtu.be/NGp3lgraFT8', 'video'),
                    res(
                      'Important Australian Celebrations and Commemorations (video)',
                      'https://youtu.be/BJkrNuv1OWw',
                      'video'
                    ),
                  ],
                }
              ),
              sub(
                'cit-world-7d',
                '(d)',
                'Attend or participate in a World Organization of the Scouting Movement (WOSM) event such as the World Scout Jamboree, World Scout Moot, World Scout Congress, Jamboree Over The Air, or Jamboree Over The Internet. Attendance at a national or regional Jamboree sponsored by a WOSM-National Scout Organization is also allowed.',
                'long_text',
                {
                  resources: [
                    res('A Recap on the 25th World Scout Jamboree (video)', 'https://youtu.be/reg45_nepRo', 'video'),
                    res(
                      'Attending a World Scout Jamboree—Once in a Lifetime or Lifechanging? (website)',
                      'https://www.scouting.org/international/international-adventure/world-scout-jamboree-stories-once-in-a-lifetime-or-lifechanging/',
                      'website'
                    ),
                    res('What Is the World Jamboree (video)', 'https://vimeo.com/1157342063/39dc53d4ba?fl=ip&fe=ec', 'video'),
                    res(
                      'International Scouting Tools and Resources (website)',
                      'https://www.scouting.org/international/resources/',
                      'website'
                    ),
                    res('World Scout Jamboree—Live Shows (website)', 'https://www.scout.org/jamboree-live', 'website'),
                    res(
                      'The Ultimate Scout Camp Packing List (website)',
                      'https://www.scout.org/news/ultimate-scout-packing-list',
                      'website'
                    ),
                    res('World Scout Jamboree Scholarship Information (website)', 'https://wsj2019.us/scholarships/', 'website'),
                  ],
                }
              ),
              sub(
                'cit-world-7e',
                '(e)',
                'Participate in or attend an international event in your area, such as an ethnic festival, concert, or play.',
                'long_text',
                {
                  resources: [
                    res('Eventbrite (website)', 'https://www.eventbrite.com/', 'website'),
                    res('Allevents (website)', 'https://allevents.in/', 'website'),
                  ],
                }
              ),
            ],
          }
        ),
      ],
    },
  },
};

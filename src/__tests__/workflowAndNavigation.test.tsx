import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const mockGetDocs = vi.fn();
const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn().mockResolvedValue(undefined);
const mockAddDoc = vi.fn().mockResolvedValue({ id: 'new-doc-id' });
const mockUpdateDoc = vi.fn().mockResolvedValue(undefined);
const mockOnSnapshot = vi.fn((..._args: any[]) => () => {});
const mockWhere = vi.fn((field: string, op: string, value: unknown) => ({ field, op, value }));
const mockQuery = vi.fn((colRef: any, ...constraints: any[]) => ({ colRef, constraints }));
const mockCollection = vi.fn((_db: any, ...pathSegments: string[]) => ({
  path: pathSegments.join('/'),
}));
const mockDoc = vi.fn((_db: any, ...pathSegments: string[]) => ({
  path: pathSegments.join('/'),
}));

let mockAuthUser: any = {
  uid: 'counselor-1',
  email: 'mbc@example.com',
  displayName: 'Jane Counselor',
};

vi.mock('firebase/auth', () => ({
  getAuth: () => ({ currentUser: mockAuthUser }),
  onAuthStateChanged: (_auth: any, cb: any) => {
    cb(mockAuthUser);
    return () => {};
  },
}));

vi.mock('firebase/firestore', () => ({
  addDoc: (...args: any[]) => mockAddDoc(...args),
  collection: (dbArg: any, ...segments: string[]) => mockCollection(dbArg, ...segments),
  deleteDoc: vi.fn(),
  doc: (dbArg: any, ...segments: string[]) => mockDoc(dbArg, ...segments),
  getDoc: (...args: any[]) => mockGetDoc(...args),
  getDocs: (...args: any[]) => mockGetDocs(...args),
  limit: vi.fn((n: number) => ({ type: 'limit', n })),
  onSnapshot: (...args: any[]) => mockOnSnapshot(...args),
  orderBy: vi.fn((field: string, dir?: string) => ({ type: 'orderBy', field, dir })),
  query: (colRef: any, ...constraints: any[]) => mockQuery(colRef, ...constraints),
  serverTimestamp: () => 'SERVER_TIMESTAMP',
  setDoc: (...args: any[]) => mockSetDoc(...args),
  updateDoc: (...args: any[]) => mockUpdateDoc(...args),
  where: (field: string, op: string, value: unknown) => mockWhere(field, op, value),
}));

vi.mock('../firebase/config', () => ({
  auth: {
    get currentUser() {
      return mockAuthUser;
    },
  },
  db: {},
  googleProvider: {},
}));

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: mockAuthUser,
    loading: false,
  }),
}));

vi.mock('../hooks/useProfile', () => ({
  useProfile: () => ({
    profile: { firstName: 'Jane', lastName: 'Counselor', role: 'counselor' },
    loading: false,
  }),
}));

vi.mock('../services/responseService', () => ({
  subscribeToEnrollmentResponses: (_scoutUid: string, _enrId: string, cb: any) => {
    cb({});
    return () => {};
  },
}));

vi.mock('../services/revisionService', () => ({
  recordWorkbookRevision: vi.fn().mockResolvedValue(undefined),
  subscribeToWorkbookRevisions: (_scoutUid: string, _enrId: string, cb: any) => {
    cb([]);
    return () => {};
  },
}));

import { BADGE_CATALOG } from '../data/badges';
import { CounselorWorkbookPage } from '../pages/CounselorWorkbookPage';
import InboxPage, { resolveNotificationTargetUrl } from '../pages/InboxPage';
import { StartBadgePage } from '../pages/StartBadgePage';
import { createEnrollment } from '../services/enrollmentService';
import { findBadgeMentionedInText, normalizeBadgeId } from '../utils/badgeMatching';

function LocationDisplay() {
  const loc = useLocation();
  return <div data-testid="current-location">{loc.pathname}</div>;
}

describe('Badge matching & Counselor workbook loading', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = {
      uid: 'counselor-1',
      email: 'mbc@example.com',
      displayName: 'Jane Counselor',
    };
  });

  it('normalizes display names and slugs to canonical catalog badge IDs', () => {
    expect(normalizeBadgeId('Citizenship in the Nation')).toBe('citizenship-in-the-nation');
    expect(normalizeBadgeId('citizenship-in-the-nation')).toBe('citizenship-in-the-nation');
    expect(
      findBadgeMentionedInText(
        'Ibrahim Rayees assigned you as their Merit Badge Counselor for Citizenship in the Nation.'
      )
    ).toEqual({
      id: 'citizenship-in-the-nation',
      name: 'Citizenship in the Nation',
    });
  });

  it('loads Scout workbook when connection stores display name instead of slug (no false empty state)', async () => {
    const citNation = BADGE_CATALOG['citizenship-in-the-nation'];
    expect(citNation).toBeDefined();

    mockGetDocs.mockImplementation(async (ref: any) => {
      const path = ref?.colRef?.path || ref?.path;
      if (path === 'counselorConnections') {
        return {
          docs: [
            {
              id: 'conn-cit-nation',
              data: () => ({
                counselorUid: 'counselor-1',
                scoutUid: 'scout-ibrahim',
                scoutName: 'Ibrahim Rayees',
                scoutMemberId: '140000001',
                status: 'active',
                twoDeepVerified: true,
                coAdults: [
                  {
                    name: 'Parent Rayees',
                    email: 'parent@example.com',
                    roleLabel: 'Parent / Guardian',
                    status: 'copied',
                  },
                ],
                coAdultEmails: ['parent@example.com'],
                // Display name stored on connection instead of slug
                assignedBadgeIds: ['Citizenship in the Nation'],
              }),
            },
          ],
          forEach(fn: any) {
            this.docs.forEach(fn);
          },
        };
      }
      if (path === 'users/scout-ibrahim/enrollments') {
        return {
          docs: [
            {
              id: 'enr-cit-nation',
              data: () => ({
                badgeId: 'citizenship-in-the-nation',
                requirementVersion: citNation.activeVersion,
                status: 'active',
                counselor: { hasCounselor: true, name: 'Jane Counselor' },
              }),
            },
          ],
        };
      }
      return { docs: [], forEach() {} };
    });

    mockGetDoc.mockImplementation(async (ref: any) => {
      if (ref.path === 'users/scout-ibrahim') {
        return {
          exists: () => true,
          data: () => ({ firstName: 'Ibrahim', lastName: 'Rayees', troopNumber: '42' }),
        };
      }
      return { exists: () => false, data: () => ({}) };
    });

    render(
      <MemoryRouter initialEntries={['/counselor/scout/scout-ibrahim/badge/citizenship-in-the-nation']}>
        <Routes>
          <Route path="/counselor/scout/:scoutUid/badge/:badgeId" element={<CounselorWorkbookPage />} />
          <Route path="/counselor/scout/:scoutUid" element={<CounselorWorkbookPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Ibrahim Rayees')).toBeInTheDocument();
    });

    expect(screen.queryByText(/No Merit Badge Workbooks Started Yet/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Citizenship in the Nation/i).length).toBeGreaterThan(0);
  });
});

describe('Clickable Inbox notification deep-linking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = {
      uid: 'counselor-1',
      email: 'mbc@example.com',
      displayName: 'Jane Counselor',
    };
  });

  it('resolves targetUrl for structured and legacy notifications across Counselor and Scout roles', () => {
    expect(
      resolveNotificationTargetUrl(
        {
          id: 'n1',
          type: 'badge_assigned',
          targetUrl: '/counselor/scout/scout-1/badge/citizenship-in-the-nation',
        },
        'counselor',
        []
      )?.url
    ).toBe('/counselor/scout/scout-1/badge/citizenship-in-the-nation');

    // Legacy text-only notification for Counselor inferred via active connections
    expect(
      resolveNotificationTargetUrl(
        {
          id: 'n2',
          type: 'badge_assigned',
          title: 'Scout Assigned Merit Badge',
          message: 'Ibrahim Rayees assigned you as their Merit Badge Counselor for Citizenship in the Nation.',
        },
        'counselor',
        [
          {
            scoutUid: 'scout-ibrahim',
            scoutName: 'Ibrahim Rayees',
            assignedBadgeIds: ['citizenship-in-the-nation'],
            status: 'active',
          },
        ]
      )?.url
    ).toBe('/counselor/scout/scout-ibrahim/badge/citizenship-in-the-nation');

    // Legacy text-only notification for Scout navigates directly to their workbook
    expect(
      resolveNotificationTargetUrl(
        {
          id: 'n3',
          type: 'counselor_review',
          title: 'Counselor Signed Off',
          message: 'Your counselor signed off Requirement 1 for Citizenship in the Nation.',
        },
        'scout',
        []
      )?.url
    ).toBe('/badges/citizenship-in-the-nation');
  });

  it('marks notification read and navigates to the Counselor merit badge workbook when clicked in InboxPage', async () => {
    mockOnSnapshot.mockImplementation((ref: any, onNext: any) => {
      const path = ref?.colRef?.path || ref?.path;
      if (path === 'users/counselor-1') {
        onNext({ exists: () => true, data: () => ({ role: 'counselor' }) });
      } else if (path === 'notifications') {
        onNext({
          docs: [
            {
              id: 'notif-badge-1',
              data: () => ({
                recipientUid: 'counselor-1',
                type: 'badge_assigned',
                title: 'Scout Assigned Merit Badge',
                message: 'Ibrahim Rayees assigned you as their Merit Badge Counselor for Citizenship in the Nation.',
                badgeId: 'citizenship-in-the-nation',
                badgeName: 'Citizenship in the Nation',
                scoutUid: 'scout-ibrahim',
                targetUrl: '/counselor/scout/scout-ibrahim/badge/citizenship-in-the-nation',
                read: false,
              }),
            },
          ],
        });
      } else {
        onNext({ docs: [] });
      }
      return () => {};
    });

    render(
      <MemoryRouter initialEntries={['/inbox']}>
        <Routes>
          <Route path="/inbox" element={<InboxPage />} />
          <Route
            path="/counselor/scout/:scoutUid/badge/:badgeId"
            element={<LocationDisplay />}
          />
        </Routes>
      </MemoryRouter>
    );

    const openBtn = await screen.findByText(/Open Workbook/i);
    fireEvent.click(openBtn);

    await waitFor(() => {
      expect(mockUpdateDoc).toHaveBeenCalledWith(
        expect.objectContaining({ path: 'notifications/notif-badge-1' }),
        { read: true }
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/counselor/scout/scout-ibrahim/badge/citizenship-in-the-nation'
      );
    });
  });
});

describe('Duplicate merit badge workbook prevention', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = {
      uid: 'scout-ibrahim',
      email: 'ibrahim@example.com',
      displayName: 'Ibrahim Rayees',
    };
  });

  it('createEnrollment returns existing enrollment ID without creating a duplicate doc', async () => {
    mockGetDocs.mockResolvedValueOnce({
      docs: [
        {
          id: 'existing-enr-1',
          data: () => ({
            badgeId: 'citizenship-in-the-nation',
            status: 'active',
          }),
        },
      ],
    });

    const returnedId = await createEnrollment({
      uid: 'scout-ibrahim',
      badgeId: 'citizenship-in-the-nation',
      requirementVersion: '2025',
      counselor: { hasCounselor: false, name: '' },
    });

    expect(returnedId).toBe('existing-enr-1');
    expect(mockAddDoc).not.toHaveBeenCalled();
  });

  it('StartBadgePage shows Workbook Already Started banner with Open Existing Workbook link and hides Start button', async () => {
    mockOnSnapshot.mockImplementation((ref: any, onNext: any) => {
      const path = ref?.colRef?.path || ref?.path;
      if (path === 'users/scout-ibrahim/enrollments') {
        onNext({
          docs: [
            {
              id: 'enr-cit-nation',
              data: () => ({ badgeId: 'citizenship-in-the-nation', status: 'active' }),
            },
          ],
        });
      } else {
        onNext({ docs: [] });
      }
      return () => {};
    });

    render(
      <MemoryRouter initialEntries={['/badges/start?badge=citizenship-in-the-nation']}>
        <Routes>
          <Route path="/badges/start" element={<StartBadgePage />} />
          <Route path="/badges/:badgeSlug" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Workbook Already Started/i)).toBeInTheDocument();
    });

    const openExistingLink = screen.getByRole('link', { name: /Open Existing Workbook/i });
    expect(openExistingLink).toHaveAttribute('href', '/badges/citizenship-in-the-nation');
    expect(
      screen.queryByRole('button', { name: /Start Citizenship in the Nation Workbook/i })
    ).not.toBeInTheDocument();
  });
});

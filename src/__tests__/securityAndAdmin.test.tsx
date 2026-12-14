import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mockGetDocs = vi.fn();
const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn().mockResolvedValue(undefined);
const mockAddDoc = vi.fn().mockResolvedValue({ id: 'notif-1' });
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

vi.mock('firebase/firestore', () => ({
  addDoc: (...args: any[]) => mockAddDoc(...args),
  collection: (dbArg: any, ...segments: string[]) => mockCollection(dbArg, ...segments),
  deleteDoc: vi.fn(),
  doc: (dbArg: any, ...segments: string[]) => mockDoc(dbArg, ...segments),
  getDoc: (...args: any[]) => mockGetDoc(...args),
  getDocs: (...args: any[]) => mockGetDocs(...args),
  limit: vi.fn((n: number) => ({ type: 'limit', n })),
  onSnapshot: (...args: any[]) => mockOnSnapshot(...args),
  orderBy: vi.fn((field: string, dir?: string) => ({ field, dir })),
  query: (colRef: any, ...constraints: any[]) => mockQuery(colRef, ...constraints),
  serverTimestamp: () => 'SERVER_TIMESTAMP',
  setDoc: (...args: any[]) => mockSetDoc(...args),
  updateDoc: (...args: any[]) => mockUpdateDoc(...args),
  where: (field: string, op: string, value: unknown) => mockWhere(field, op, value),
}));

vi.mock('../firebase/config', () => ({
  auth: { currentUser: { uid: 'counselor-1', email: 'mbc@example.com' } },
  db: {},
  googleProvider: {},
}));

let mockAuthUser: any = {
  uid: 'counselor-1',
  email: 'mbc@example.com',
  displayName: 'Jane Counselor',
};
let mockUserProfile: any = {
  firstName: 'Jane',
  lastName: 'Counselor',
  role: 'counselor',
  isAdmin: false,
};

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: mockAuthUser,
    loading: false,
  }),
}));

vi.mock('../hooks/useProfile', () => ({
  useProfile: () => ({
    profile: mockUserProfile,
    loading: false,
  }),
}));

vi.mock('../hooks/useIsAdmin', () => ({
  useIsAdmin: () => ({
    user: mockAuthUser,
    isAdmin: Boolean(mockUserProfile?.isAdmin || mockUserProfile?.role === 'admin'),
    checking: false,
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
import {
  CounselorWorkbookPage,
  UNASSIGNED_BADGE_BLOCK_MESSAGE,
  getAuthorizedBadgeIdsForCounselor,
} from '../pages/CounselorWorkbookPage';
import { addCopiedAdultToConnection } from '../services/counselorService';
import {
  AdminDashboardPage,
  computeTwoDeepMetrics,
  filterAdminUsers,
  isConnectionTwoDeepCompliant,
} from '../pages/AdminDashboardPage';
import { sanitizeHttpsUrl } from '../utils/urlSanitizer';

const BADGE_IDS = Object.keys(BADGE_CATALOG);
const BADGE_A_ID = BADGE_IDS[0];
const BADGE_B_ID = BADGE_IDS[1];
const BADGE_A = BADGE_CATALOG[BADGE_A_ID];
const BADGE_B = BADGE_CATALOG[BADGE_B_ID];

describe('Counselor badge-level isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = {
      uid: 'counselor-1',
      email: 'mbc@example.com',
      displayName: 'Jane Counselor',
    };
    mockUserProfile = {
      firstName: 'Jane',
      lastName: 'Counselor',
      role: 'counselor',
      isAdmin: false,
    };
  });

  it('collects only active/connected assigned badge IDs for a counselor', () => {
    const authorized = getAuthorizedBadgeIdsForCounselor(
      [
        {
          counselorUid: 'counselor-1',
          status: 'active',
          assignedBadgeIds: [BADGE_A_ID],
        },
        {
          counselorUid: 'counselor-1',
          status: 'revoked',
          assignedBadgeIds: [BADGE_B_ID],
        },
        {
          counselorUid: 'other-counselor',
          status: 'active',
          assignedBadgeIds: [BADGE_B_ID],
        },
      ],
      [
        { id: BADGE_B_ID, badgeId: BADGE_B_ID, counselorUid: 'other-counselor' },
      ],
      'counselor-1'
    );

    expect(authorized.has(BADGE_A_ID)).toBe(true);
    expect(authorized.has(BADGE_B_ID)).toBe(false);
  });

  it('blocks counselor from viewing an unassigned merit badge route', async () => {
    mockGetDocs.mockImplementation(async (ref: any) => {
      const path = ref?.colRef?.path || ref?.path;
      if (path === 'counselorConnections') {
        return {
          docs: [
            {
              id: 'counselor-1_scout-1',
              data: () => ({
                counselorUid: 'counselor-1',
                scoutUid: 'scout-1',
                scoutName: 'Alex Scout',
                status: 'active',
                assignedBadgeIds: [BADGE_A_ID],
                badgeIds: [BADGE_A_ID],
              }),
            },
          ],
          forEach(fn: any) {
            this.docs.forEach(fn);
          },
        };
      }
      if (path === 'users/scout-1/enrollments') {
        return {
          docs: [
            {
              id: 'enr-a',
              data: () => ({
                badgeId: BADGE_A_ID,
                requirementVersion: BADGE_A.activeVersion,
                status: 'active',
              }),
            },
            {
              id: 'enr-b',
              data: () => ({
                badgeId: BADGE_B_ID,
                requirementVersion: BADGE_B.activeVersion,
                status: 'active',
              }),
            },
          ],
        };
      }
      return { docs: [], forEach() {} };
    });

    mockGetDoc.mockResolvedValue({ exists: () => false, data: () => ({}) });

    render(
      <MemoryRouter initialEntries={[`/counselor/scout/scout-1/badge/${BADGE_B_ID}`]}>
        <Routes>
          <Route
            path="/counselor/scout/:scoutUid/badge/:badgeId"
            element={<CounselorWorkbookPage />}
          />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(UNASSIGNED_BADGE_BLOCK_MESSAGE)).toBeInTheDocument();
    });
    expect(screen.queryByText(BADGE_B.name)).not.toBeInTheDocument();
  });

  it('hides unassigned badges from the badge switcher when viewing an assigned badge', async () => {
    mockGetDocs.mockImplementation(async (ref: any) => {
      const path = ref?.colRef?.path || ref?.path;
      if (path === 'counselorConnections') {
        return {
          docs: [
            {
              id: 'counselor-1_scout-1',
              data: () => ({
                counselorUid: 'counselor-1',
                scoutUid: 'scout-1',
                scoutName: 'Alex Scout',
                status: 'active',
                assignedBadgeIds: [BADGE_A_ID],
              }),
            },
          ],
          forEach(fn: any) {
            this.docs.forEach(fn);
          },
        };
      }
      if (path === 'users/scout-1/enrollments') {
        return {
          docs: [
            {
              id: 'enr-a',
              data: () => ({
                badgeId: BADGE_A_ID,
                requirementVersion: BADGE_A.activeVersion,
                status: 'active',
              }),
            },
            {
              id: 'enr-b',
              data: () => ({
                badgeId: BADGE_B_ID,
                requirementVersion: BADGE_B.activeVersion,
                status: 'active',
              }),
            },
          ],
        };
      }
      return { docs: [], forEach() {} };
    });

    mockGetDoc.mockResolvedValue({ exists: () => false, data: () => ({}) });

    render(
      <MemoryRouter initialEntries={[`/counselor/scout/scout-1/badge/${BADGE_A_ID}`]}>
        <Routes>
          <Route
            path="/counselor/scout/:scoutUid/badge/:badgeId"
            element={<CounselorWorkbookPage />}
          />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Assigned Merit Badges \(1\)/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(BADGE_A.name).length).toBeGreaterThan(0);
    expect(screen.queryByText(BADGE_B.name)).not.toBeInTheDocument();
  });
});

describe('Two-Deep self-copy prevention', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects a counselor attempting to copy their own email as the second adult', async () => {
    const connection: any = {
      id: 'counselor-1_scout-1',
      counselorUid: 'counselor-1',
      counselorName: 'Jane Counselor',
      counselorEmail: 'mbc@example.com',
      scoutUid: 'scout-1',
      scoutName: 'Alex Scout',
      scoutEmail: 'scout@example.com',
      coAdults: [],
      coAdultEmails: [],
      coAdultUids: [],
    };

    await expect(
      addCopiedAdultToConnection({
        connection,
        adultName: 'Jane Counselor',
        adultEmail: 'MBC@example.com',
        roleLabel: 'Unit Leader',
        addedByUid: 'counselor-1',
        addedByName: 'Jane Counselor',
      })
    ).rejects.toThrow(/separate adult/i);
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });
});

describe('Admin panel role guard, filtering & Two-Deep compliance metrics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects non-admin users away from AdminDashboardPage', async () => {
    mockAuthUser = {
      uid: 'scout-1',
      email: 'scout@example.com',
      displayName: 'Alex Scout',
    };
    mockUserProfile = {
      firstName: 'Alex',
      lastName: 'Scout',
      role: 'scout',
      isAdmin: false,
    };

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/admin" element={<AdminDashboardPage embedded />} />
          <Route path="/" element={<div>Dashboard Home</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Dashboard Home')).toBeInTheDocument();
    });
  });

  it('computes Two-Deep compliance metrics accurately across active connections', () => {
    const connections: any[] = [
      {
        id: 'c1',
        counselorUid: 'counselor-1',
        scoutUid: 'scout-1',
        status: 'active',
        twoDeepVerified: true,
        coAdultEmails: ['parent@example.com'],
        coAdultUids: [],
      },
      {
        id: 'c2',
        counselorUid: 'counselor-2',
        scoutUid: 'scout-2',
        status: 'connected',
        twoDeepVerified: false,
        coAdultEmails: [],
        coAdultUids: [],
      },
      {
        id: 'c3',
        counselorUid: 'counselor-3',
        scoutUid: 'scout-3',
        status: 'revoked',
        twoDeepVerified: false,
        coAdultEmails: [],
        coAdultUids: [],
      },
    ];

    expect(isConnectionTwoDeepCompliant(connections[0])).toBe(true);
    expect(isConnectionTwoDeepCompliant(connections[1])).toBe(false);

    const metrics = computeTwoDeepMetrics(connections);
    expect(metrics.totalActive).toBe(2);
    expect(metrics.compliantCount).toBe(1);
    expect(metrics.nonCompliant).toHaveLength(1);
    expect(metrics.nonCompliant[0].id).toBe('c2');
    expect(metrics.complianceRate).toBe(50);
  });

  it('filters admin directory users by search query, role, and suspended status', () => {
    const users: any[] = [
      {
        uid: 'u1',
        name: 'Alex Rivera',
        firstName: 'Alex',
        lastName: 'Rivera',
        email: 'alex@troop42.org',
        memberId: '137000111',
        troopNumber: '42',
        role: 'scout',
        disabled: false,
      },
      {
        uid: 'u2',
        name: 'Jordan Lee',
        firstName: 'Jordan',
        lastName: 'Lee',
        email: 'jordan@council.org',
        memberId: '137000222',
        troopNumber: '99',
        role: 'counselor',
        disabled: true,
      },
      {
        uid: 'u3',
        name: 'Sam Admin',
        firstName: 'Sam',
        lastName: 'Admin',
        email: 'sam@mbbuddy.org',
        memberId: '137000333',
        troopNumber: '',
        role: 'admin',
        disabled: false,
      },
    ];

    expect(filterAdminUsers(users, '137000111', 'all')).toHaveLength(1);
    expect(filterAdminUsers(users, '137000111', 'all')[0].uid).toBe('u1');
    expect(filterAdminUsers(users, '', 'disabled')).toHaveLength(1);
    expect(filterAdminUsers(users, '', 'disabled')[0].uid).toBe('u2');
    expect(filterAdminUsers(users, '', 'admin')).toHaveLength(1);
    expect(filterAdminUsers(users, '', 'admin')[0].uid).toBe('u3');
  });
});

describe('Attachment URL sanitization', () => {
  it('allows https URLs and blocks javascript, data, and http URLs', () => {
    const safeHttps = ['https:', '', 'mb-buddy.web.app', 'files', 'photo.png'].join('/');
    const unsafeHttp = ['http:', '', 'mb-buddy.web.app', 'files', 'file.pdf'].join('/');
    const unsafeJs = 'javascript:' + 'alert(1)';
    const unsafeData = 'data:' + 'text/html,test';

    expect(sanitizeHttpsUrl(safeHttps)).toBe(safeHttps);
    expect(sanitizeHttpsUrl(unsafeJs)).toBeNull();
    expect(sanitizeHttpsUrl(unsafeData)).toBeNull();
    expect(sanitizeHttpsUrl(unsafeHttp)).toBeNull();
    expect(sanitizeHttpsUrl('')).toBeNull();
  });
});

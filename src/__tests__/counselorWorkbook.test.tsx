import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mockGetDocs = vi.fn();
const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn().mockResolvedValue(undefined);
const mockAddDoc = vi.fn().mockResolvedValue({ id: 'notif-1' });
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
  query: (colRef: any, ...constraints: any[]) => mockQuery(colRef, ...constraints),
  serverTimestamp: () => 'SERVER_TIMESTAMP',
  setDoc: (...args: any[]) => mockSetDoc(...args),
  updateDoc: vi.fn(),
  where: (field: string, op: string, value: unknown) => mockWhere(field, op, value),
}));

vi.mock('../firebase/config', () => ({
  auth: { currentUser: { uid: 'counselor-1', email: 'mbc@example.com' } },
  db: {},
  googleProvider: {},
}));

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { uid: 'counselor-1', email: 'mbc@example.com', displayName: 'Jane Counselor' },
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

import { CounselorWorkbookPage } from '../pages/CounselorWorkbookPage';
import { BADGE_CATALOG } from '../data/badges';

const FIRST_BADGE_ID = Object.keys(BADGE_CATALOG)[0];
const FIRST_BADGE = BADGE_CATALOG[FIRST_BADGE_ID];

function renderWorkbookRoute(path = `/counselor/scout/scout-1/badge/${FIRST_BADGE_ID}`) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/counselor/scout/:scoutUid/badge/:badgeId" element={<CounselorWorkbookPage />} />
        <Route path="/counselor/scout/:scoutUid" element={<CounselorWorkbookPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('CounselorWorkbookPage connection loading & Two-Deep enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads Scout workbook using rule-compliant scoped query and locks notes without Two-Deep adult', async () => {
    mockGetDocs.mockImplementation(async (ref: any) => {
      const path = ref?.colRef?.path || ref?.path;
      if (path === 'counselorConnections') {
        const hasCounselorFilter = (ref.constraints || []).some(
          (c: any) => c.field === 'counselorUid' && c.value === 'counselor-1'
        );
        const hasScoutFilter = (ref.constraints || []).some(
          (c: any) => c.field === 'scoutUid' && c.value === 'scout-1'
        );
        if (hasCounselorFilter && hasScoutFilter) {
          return {
            docs: [
              {
                id: 'random-conn-id',
                data: () => ({
                  counselorUid: 'counselor-1',
                  scoutUid: 'scout-1',
                  scoutName: 'Alex Scout',
                  scoutMemberId: '137000111',
                  status: 'active',
                  twoDeepVerified: false,
                  coAdults: [],
                  coAdultEmails: [],
                  assignedBadgeIds: [FIRST_BADGE_ID],
                }),
              },
            ],
            forEach(fn: any) {
              this.docs.forEach(fn);
            },
          };
        }
        throw new Error('permission-denied: unscoped query not allowed');
      }
      if (path === 'users/scout-1/enrollments') {
        return {
          docs: [
            {
              id: 'enr-1',
              data: () => ({
                badgeId: FIRST_BADGE_ID,
                requirementVersion: FIRST_BADGE.activeVersion,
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
      if (ref.path === 'users/scout-1') {
        return {
          exists: () => true,
          data: () => ({ firstName: 'Alex', lastName: 'Scout', troopNumber: '42' }),
        };
      }
      return { exists: () => false, data: () => ({}) };
    });

    renderWorkbookRoute();

    await waitFor(() => {
      expect(screen.getByText('Alex Scout')).toBeInTheDocument();
    });

    // Two-Deep lock banner & disabled feedback textareas
    expect(screen.getByText(/Two-Deep Required for Notes/i)).toBeInTheDocument();
    const textareas = screen.getAllByRole('textbox');
    expect(textareas.length).toBeGreaterThan(0);
    expect(textareas[0]).toBeDisabled();

    // Verify deterministic mirror doc was synced for Firestore rules
    const mirroredCall = mockSetDoc.mock.calls.find(
      ([docRef]) => docRef?.path === 'counselorConnections/counselor-1_scout-1'
    );
    expect(mirroredCall).toBeDefined();
  });

  it('accepts legacy status="connected", falls back to users/{scoutUid}/badges, and unlocks notes when Two-Deep is active', async () => {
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
                scoutName: 'Sam Scout',
                status: 'connected',
                twoDeepVerified: true,
                coAdults: [
                  {
                    name: 'Pat Parent',
                    email: 'parent@example.com',
                    roleLabel: 'Parent / Guardian',
                    status: 'copied',
                  },
                ],
                coAdultEmails: ['parent@example.com'],
              }),
            },
          ],
          forEach(fn: any) {
            this.docs.forEach(fn);
          },
        };
      }
      if (path === 'users/scout-1/enrollments') {
        return { docs: [] };
      }
      if (path === 'users/scout-1/badges') {
        return {
          docs: [
            {
              id: FIRST_BADGE_ID,
              data: () => ({
                badgeId: FIRST_BADGE_ID,
                badgeName: FIRST_BADGE.name,
                counselorUid: 'counselor-1',
              }),
            },
          ],
        };
      }
      return { docs: [], forEach() {} };
    });

    mockGetDoc.mockImplementation(async (ref: any) => {
      if (ref.path === 'users/scout-1') {
        return { exists: () => true, data: () => ({ firstName: 'Sam', lastName: 'Scout' }) };
      }
      return { exists: () => false, data: () => ({}) };
    });

    renderWorkbookRoute('/counselor/scout/scout-1');

    await waitFor(() => {
      expect(screen.getByText('Sam Scout')).toBeInTheDocument();
    });

    expect(screen.getByText(/Two-Deep Active/i)).toBeInTheDocument();
    const textareas = screen.getAllByRole('textbox');
    expect(textareas.length).toBeGreaterThan(0);
    expect(textareas[0]).not.toBeDisabled();
  });
});

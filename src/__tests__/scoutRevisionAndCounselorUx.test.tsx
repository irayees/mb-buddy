import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mockGetDocs = vi.fn();
const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn().mockResolvedValue(undefined);
const mockAddDoc = vi.fn().mockResolvedValue({ id: 'new-notif-id' });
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

const mockResubmitRequirementForReview = vi.fn().mockResolvedValue(undefined);
const mockSaveRequirementResponse = vi.fn().mockResolvedValue(undefined);
const mockRecordWorkbookRevision = vi.fn().mockResolvedValue(undefined);
const mockListUserEnrollments = vi.fn();
const mockSubscribeUserConnections = vi.fn();

let mockAuthUser: any = {
  uid: 'scout-ibrahim',
  email: 'ibrahim@example.com',
  displayName: 'Ibrahim Rayees',
};

let mockResponsesMap: Record<string, any> = {};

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

vi.mock('../hooks/useIsAdmin', () => ({
  useIsAdmin: () => ({ isAdmin: false, loading: false }),
}));

vi.mock('../hooks/useProfile', () => ({
  useProfile: () => ({
    profile: { firstName: 'Jane', lastName: 'Counselor', role: 'counselor' },
    loading: false,
  }),
}));

vi.mock('../services/enrollmentService', () => ({
  listUserEnrollments: (...args: any[]) => mockListUserEnrollments(...args),
  createEnrollment: vi.fn(),
  getEnrollment: vi.fn(),
  deleteEnrollment: vi.fn(),
  resetEnrollmentProgress: vi.fn(),
  updateEnrollmentCounselor: vi.fn().mockResolvedValue(undefined),
  updateEnrollmentTargetDate: vi.fn().mockResolvedValue(undefined),
  logWorkbookExport: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../services/responseService', () => ({
  subscribeToEnrollmentResponses: (_uid: string, _enrId: string, cb: any) => {
    cb(mockResponsesMap);
    return () => {};
  },
  saveRequirementResponse: (...args: any[]) => mockSaveRequirementResponse(...args),
  resubmitRequirementForReview: (...args: any[]) => mockResubmitRequirementForReview(...args),
}));

vi.mock('../services/revisionService', () => ({
  recordWorkbookRevision: (...args: any[]) => mockRecordWorkbookRevision(...args),
  subscribeToWorkbookRevisions: (_uid: string, _enrId: string, cb: any) => {
    cb([]);
    return () => {};
  },
  summarizeResponseValue: (val: any) => JSON.stringify(val ?? {}),
}));

vi.mock('../services/shareService', () => ({
  enableWorkbookShare: vi.fn(),
  disableWorkbookShare: vi.fn(),
  syncSharedWorkbook: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../pdf/workbookGenerator', () => ({
  generateWorkbookPdf: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../services/counselorService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/counselorService')>();
  return {
    ...actual,
    CO_ADULT_ROLE_OPTIONS: ['Parent / Guardian', 'Scoutmaster', 'Committee Chair'],
    addCopiedAdultToConnection: vi.fn().mockResolvedValue(undefined),
    connectOrRequestScout: vi.fn(),
    ensureCounselorAccessGrant: vi.fn().mockResolvedValue(undefined),
    fetchScoutProgressDetails: vi.fn(),
    removeConnection: vi.fn(),
    removeCopiedAdultFromConnection: vi.fn(),
    requestAddBadgesToExistingConnection: vi.fn(),
    requestCounselorFromScout: vi.fn(),
    respondToConnectionRequest: vi.fn(),
    subscribeUserConnections: (...args: any[]) => mockSubscribeUserConnections(...args),
  };
});

import { BADGE_CATALOG } from '../data/badges';
import { BadgeWorkspacePage } from '../pages/BadgeWorkspacePage';
import { CounselorWorkbookPage } from '../pages/CounselorWorkbookPage';
import { CounselorPage } from '../pages/CounselorPage';

const scoutProfile: any = {
  uid: 'scout-ibrahim',
  firstName: 'Ibrahim',
  lastName: 'Rayees',
  email: 'ibrahim@example.com',
  memberId: '140000001',
  role: 'scout',
};

describe('Scout revision & resubmission workflow + single Counselor header', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOnSnapshot.mockImplementation(() => () => {});
    mockAuthUser = {
      uid: 'scout-ibrahim',
      email: 'ibrahim@example.com',
      displayName: 'Ibrahim Rayees',
    };
    mockResponsesMap = {};
  });

  it('keeps Needs Revision requirement editable, shows Counselor feedback banner, resubmits, logs revision, and notifies Counselor', async () => {
    const citNation = BADGE_CATALOG['citizenship-in-the-nation'];
    const firstReq = citNation.versions[citNation.activeVersion].requirements[0];

    mockListUserEnrollments.mockResolvedValue([
      {
        id: 'enr-cit-nation',
        badgeId: 'citizenship-in-the-nation',
        requirementVersion: citNation.activeVersion,
        status: 'active',
        counselor: { hasCounselor: true, name: 'Test 123' },
      },
    ]);

    mockResponsesMap = {
      [firstReq.id]: {
        requirementId: firstReq.id,
        responseData: { text: 'Initial draft answer' },
        counselorReview: {
          status: 'needs_revision',
          notes: 'Please add two more details about constitutional rights.',
          updatedByUid: 'counselor-test-123',
          updatedByName: 'Test 123',
        },
      },
    };

    mockOnSnapshot.mockImplementation((ref: any, onNext: any) => {
      const path = ref?.colRef?.path || ref?.path;
      if (path === 'counselorConnections') {
        onNext({
          docs: [
            {
              id: 'conn-1',
              data: () => ({
                scoutUid: 'scout-ibrahim',
                counselorUid: 'counselor-test-123',
                counselorName: 'Test 123',
                status: 'active',
                assignedBadgeIds: ['citizenship-in-the-nation'],
              }),
            },
          ],
        });
      } else {
        onNext({ docs: [] });
      }
      return () => {};
    });

    mockGetDoc.mockResolvedValue({ exists: () => false, data: () => ({}) });

    render(
      <MemoryRouter initialEntries={['/badges/citizenship-in-the-nation']}>
        <Routes>
          <Route path="/badges/:badgeSlug" element={<BadgeWorkspacePage profile={scoutProfile} />} />
        </Routes>
      </MemoryRouter>
    );

    // Overview renders single top Counselor header and NO duplicate bottom Link a Merit Badge Counselor panel
    await waitFor(() => {
      expect(screen.getByText('Citizenship in the Nation')).toBeInTheDocument();
      expect(screen.getAllByText(/Needs Revision/i).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/Link a Merit Badge Counselor/i)).not.toBeInTheDocument();

    // Open the first requirement
    const reqButton = screen.getByRole('button', { name: new RegExp(`Requirement ${firstReq.number}`, 'i') });
    fireEvent.click(reqButton);

    // Prominent Counselor feedback banner appears
    await waitFor(() => {
      expect(screen.getByText(/Revision Requested by Counselor/i)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Please add two more details about constitutional rights\./i)
    ).toBeInTheDocument();

    // Inputs remain fully editable (not disabled)
    const textboxes = screen.getAllByRole('textbox');
    expect(textboxes.length).toBeGreaterThan(0);
    expect(textboxes[0]).not.toBeDisabled();
    fireEvent.change(textboxes[0], {
      target: { value: 'Updated answer with constitutional rights details.' },
    });

    // Click Resubmit for Counselor Review
    const resubmitBtn = screen.getByRole('button', { name: /Resubmit for Counselor Review/i });
    fireEvent.click(resubmitBtn);

    await waitFor(() => {
      expect(mockResubmitRequirementForReview).toHaveBeenCalledWith(
        expect.objectContaining({
          uid: 'scout-ibrahim',
          enrollmentId: 'enr-cit-nation',
          requirementId: firstReq.id,
        })
      );
    });

    expect(mockRecordWorkbookRevision).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'Resubmitted requirement for Counselor review',
        requirementId: firstReq.id,
        actorRole: 'scout',
      })
    );

    expect(mockAddDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'notifications' }),
      expect.objectContaining({
        recipientUid: 'counselor-test-123',
        type: 'requirement_resubmitted',
        targetUrl: '/counselor/scout/scout-ibrahim/badge/citizenship-in-the-nation',
      })
    );
  });

  it('displays Resubmitted by Scout badge and callout banner in CounselorWorkbookPage', async () => {
    const citNation = BADGE_CATALOG['citizenship-in-the-nation'];
    const firstReq = citNation.versions[citNation.activeVersion].requirements[0];

    mockAuthUser = {
      uid: 'counselor-test-123',
      email: 'mbc@example.com',
      displayName: 'Test 123',
    };

    mockResponsesMap = {
      [firstReq.id]: {
        requirementId: firstReq.id,
        responseData: { text: 'Updated answer from Scout' },
        counselorReview: {
          status: 'resubmitted',
          notes: 'Please expand your answer.',
          updatedByUid: 'counselor-test-123',
          updatedByName: 'Test 123',
          resubmittedAt: new Date().toISOString(),
        },
      },
    };

    mockGetDocs.mockImplementation(async (ref: any) => {
      const path = ref?.colRef?.path || ref?.path;
      if (path === 'counselorConnections') {
        return {
          docs: [
            {
              id: 'conn-1',
              data: () => ({
                counselorUid: 'counselor-test-123',
                scoutUid: 'scout-ibrahim',
                scoutName: 'Ibrahim Rayees',
                status: 'active',
                twoDeepVerified: true,
                coAdults: [{ name: 'Parent Rayees', email: 'p@example.com', roleLabel: 'Parent / Guardian' }],
                assignedBadgeIds: ['citizenship-in-the-nation'],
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
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Ibrahim Rayees')).toBeInTheDocument();
    });

    expect(screen.getAllByText(/Resubmitted by Scout/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Updated by Scout:/i)).toBeInTheDocument();
  });
});

describe('Scout CounselorPage UX redesign', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = {
      uid: 'scout-ibrahim',
      email: 'ibrahim@example.com',
      displayName: 'Ibrahim Rayees',
    };
  });

  it('renders intuitive Scout Counselor view without Counselor-only View Workbook Progress or redundant Add to Badge buttons', async () => {
    const activeConn = {
      id: 'conn-1',
      scoutUid: 'scout-ibrahim',
      scoutName: 'Ibrahim Rayees',
      counselorUid: 'counselor-test-123',
      counselorName: 'Test 123',
      counselorMemberId: '998877',
      status: 'active',
      twoDeepVerified: true,
      coAdults: [
        { name: 'Parent Rayees', email: 'parent@example.com', roleLabel: 'Parent / Guardian' },
      ],
      assignedBadgeIds: ['citizenship-in-the-nation'],
    };

    mockSubscribeUserConnections.mockImplementation((_uid: string, _email: string, cb: any) => {
      cb([activeConn]);
      return () => {};
    });

    mockOnSnapshot.mockImplementation((ref: any, onNext: any) => {
      const path = ref?.colRef?.path || ref?.path;
      if (path === 'users/scout-ibrahim') {
        onNext({ exists: () => true, data: () => scoutProfile });
      } else if (path === 'counselorConnections') {
        onNext({
          docs: [{ id: activeConn.id, data: () => activeConn }],
        });
      } else if (path === 'users/scout-ibrahim/enrollments') {
        onNext({
          docs: [
            {
              id: 'enr-cit',
              data: () => ({
                badgeId: 'citizenship-in-the-nation',
                badgeName: 'Citizenship in the Nation',
              }),
            },
            {
              id: 'enr-camping',
              data: () => ({
                badgeId: 'camping',
                badgeName: 'Camping',
              }),
            },
          ],
        });
      } else {
        onNext({ empty: true, docs: [] });
      }
      return () => {};
    });

    render(
      <MemoryRouter initialEntries={['/counselor']}>
        <Routes>
          <Route path="/counselor" element={<CounselorPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('My Merit Badge Counselors')).toBeInTheDocument();
    });

    // Unified header & Request button
    expect(screen.getByRole('button', { name: /Request a New Counselor/i })).toBeInTheDocument();

    // Counselor card shows clickable badge pill linking to workbook + inline unlink button
    const badgePillLink = screen.getByRole('link', { name: 'Citizenship in the Nation' });
    expect(badgePillLink).toHaveAttribute('href', '/badges/citizenship-in-the-nation');
    expect(
      screen.getByRole('button', { name: 'Unlink Citizenship in the Nation' })
    ).toBeInTheDocument();

    // Started badges section: assigned badge shows Open Workbook + Change / Unlink, NO "Add to Badge"
    expect(screen.getByText('My Started Merit Badges')).toBeInTheDocument();
    expect(screen.getByText('Assigned to: Test 123')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Workbook/i })).toHaveAttribute(
      'href',
      '/badges/citizenship-in-the-nation'
    );
    expect(screen.getByRole('button', { name: /Change \/ Unlink/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add to Badge/i })).not.toBeInTheDocument();

    // Unassigned badge shows Assign Counselor button (disabled until a counselor is picked)
    expect(screen.getByText('No Counselor assigned yet')).toBeInTheDocument();
    const assignBtn = screen.getByRole('button', { name: /Assign Counselor/i });
    expect(assignBtn).toBeDisabled();

    // Two-Deep section shows Scout-friendly controls and NO Counselor-only "View Workbook Progress"
    expect(screen.getByText('Two-Deep Leadership & Copied Adults')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Add \/ Copy a Parent or Leader/i })
    ).toBeInTheDocument();
    expect(screen.queryByText(/View Workbook Progress/i)).not.toBeInTheDocument();
  });
});

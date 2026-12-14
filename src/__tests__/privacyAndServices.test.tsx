import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockGetDocs = vi.fn();
const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn().mockResolvedValue(undefined);
const mockAddDoc = vi.fn().mockResolvedValue({ id: 'new-doc-id' });

vi.mock('firebase/firestore', () => ({
  addDoc: (...args: any[]) => mockAddDoc(...args),
  collection: (_db: any, ...segments: string[]) => ({ path: segments.join('/') }),
  deleteDoc: vi.fn(),
  doc: (_db: any, ...segments: string[]) => ({ path: segments.join('/') }),
  getDoc: (...args: any[]) => mockGetDoc(...args),
  getDocs: (...args: any[]) => mockGetDocs(...args),
  limit: vi.fn((n: number) => ({ type: 'limit', n })),
  onSnapshot: vi.fn(() => () => {}),
  query: (colRef: any, ...constraints: any[]) => ({ colRef, constraints }),
  serverTimestamp: () => 'SERVER_TIMESTAMP',
  setDoc: (...args: any[]) => mockSetDoc(...args),
  updateDoc: vi.fn(),
  where: (field: string, op: string, value: unknown) => ({ field, op, value }),
}));

vi.mock('../firebase/config', () => ({
  auth: { currentUser: { uid: 'counselor-1' } },
  db: {},
}));

import {
  connectOrRequestScout,
  ensureCounselorAccessGrant,
  getDeterministicConnectionId,
  isActiveConnectionStatus,
} from '../services/counselorService';
import { recordWorkbookRevision, summarizeResponseValue } from '../services/revisionService';
import { WorkbookRevisionHistory } from '../components/WorkbookRevisionHistory';
import type { WorkbookRevisionEntry } from '../types/badge';

describe('Minor privacy, anti-enumeration, and deterministic counselor access grants', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates deterministic connection IDs and active/connected status normalization', () => {
    expect(getDeterministicConnectionId('c1', 's1')).toBe('c1_s1');
    expect(isActiveConnectionStatus('active')).toBe(true);
    expect(isActiveConnectionStatus('connected')).toBe(true);
    expect(isActiveConnectionStatus('pending')).toBe(false);
    expect(isActiveConnectionStatus('declined')).toBe(false);
  });

  it('writes deterministic mirror and authorizedCounselors grant only for active/connected links', async () => {
    await ensureCounselorAccessGrant({
      id: 'pending-id',
      counselorUid: 'c1',
      scoutUid: 's1',
      status: 'pending',
    });
    expect(mockSetDoc).not.toHaveBeenCalled();

    await ensureCounselorAccessGrant({
      id: 'random-id',
      counselorUid: 'c1',
      scoutUid: 's1',
      status: 'connected',
    });
    expect(mockSetDoc).toHaveBeenCalledTimes(2);
    expect(mockSetDoc.mock.calls[0][0].path).toBe('counselorConnections/c1_s1');
    expect(mockSetDoc.mock.calls[1][0].path).toBe('users/s1/authorizedCounselors/c1');
  });

  it('prevents Scout account enumeration by returning the same generic error for bad ID or mismatched name', async () => {
    mockGetDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ firstName: 'Jane', lastName: 'Counselor', memberId: '999000111' }),
    });

    // Case 1: Member ID does not exist
    mockGetDocs.mockResolvedValueOnce({ docs: [] });
    await expect(
      connectOrRequestScout({
        counselorUid: 'counselor-1',
        counselorName: 'Jane Counselor',
        counselorEmail: 'mbc@example.com',
        counselorMemberId: '999000111',
        memberId: '111222333',
        firstName: 'Alex',
      })
    ).rejects.toThrow(
      'No Scout account matched that Member ID and name. Please verify both with the Scout.'
    );

    // Case 2: Member ID exists, but first name does not match
    mockGetDocs.mockResolvedValueOnce({
      docs: [
        {
          id: 'scout-1',
          data: () => ({
            firstName: 'Jordan',
            lastName: 'Lee',
            email: 'jordan@example.com',
            memberId: '111222333',
            role: 'scout',
          }),
        },
      ],
    });
    await expect(
      connectOrRequestScout({
        counselorUid: 'counselor-1',
        counselorName: 'Jane Counselor',
        counselorEmail: 'mbc@example.com',
        counselorMemberId: '999000111',
        memberId: '111222333',
        firstName: 'WrongName',
      })
    ).rejects.toThrow(
      'No Scout account matched that Member ID and name. Please verify both with the Scout.'
    );
  });

  it('masks scoutName in return payload when sending a pending connection request', async () => {
    mockGetDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ firstName: 'Jane', lastName: 'Counselor', memberId: '999000111' }),
    });

    // 1st getDocs: findScoutByMemberId, 2nd getDocs: existing connections check
    mockGetDocs
      .mockResolvedValueOnce({
        docs: [
          {
            id: 'scout-1',
            data: () => ({
              firstName: 'Alex',
              lastName: 'Rivera',
              email: 'alex@example.com',
              memberId: '137482910',
              role: 'scout',
            }),
          },
        ],
      })
      .mockResolvedValueOnce({ docs: [] });

    const result = await connectOrRequestScout({
      counselorUid: 'counselor-1',
      counselorName: 'Jane Counselor',
      counselorEmail: 'mbc@example.com',
      counselorMemberId: '999000111',
      memberId: '137482910',
      firstName: 'Alex',
      lastName: 'Rivera',
      badgeIds: ['camping'],
      badgeNames: ['Camping'],
    });

    expect(result.status).toBe('pending');
    expect(result.scoutName).toBe('');
    expect(mockAddDoc).toHaveBeenCalled();
  });
});

describe('Workbook Revision History & Restore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('summarizes structured responses and records workbook revisions', async () => {
    expect(summarizeResponseValue(undefined)).toBe('(empty)');
    expect(summarizeResponseValue({ text: 'Prepared first aid kit', acknowledged: true })).toContain(
      'Prepared first aid kit'
    );

    await recordWorkbookRevision({
      scoutUid: 'scout-1',
      enrollmentId: 'enr-1',
      requirementId: 'req-1',
      requirementNumber: '1a',
      actorUid: 'scout-1',
      actorName: 'Alex Scout',
      actorRole: 'scout',
      action: 'Updated response',
      previousValue: 'Draft 1',
      newValue: 'Final answer',
    });

    expect(mockAddDoc).toHaveBeenCalledTimes(1);
    expect(mockAddDoc.mock.calls[0][0].path).toBe('users/scout-1/enrollments/enr-1/revisions');
  });

  it('renders revision entries and invokes onRestore when restoring an earlier version', async () => {
    const onRestore = vi.fn().mockResolvedValue(undefined);
    const revisions: WorkbookRevisionEntry[] = [
      {
        id: 'rev-1',
        requirementId: 'req-1',
        requirementNumber: '1a',
        actorUid: 'scout-1',
        actorName: 'Alex Scout',
        actorRole: 'scout',
        action: 'Updated response',
        previousValue: 'Earlier version text',
        newValue: 'Newer version text',
        previousResponseData: { text: 'Earlier version text' },
        newResponseData: { text: 'Newer version text' },
        createdAt: new Date().toISOString(),
      },
    ];

    render(
      <WorkbookRevisionHistory
        open={true}
        onClose={vi.fn()}
        revisions={revisions}
        canRestore={true}
        onRestore={onRestore}
      />
    );

    expect(screen.getByText(/Earlier version text/i)).toBeInTheDocument();
    const restoreBtn = screen.getByRole('button', { name: /restore/i });
    fireEvent.click(restoreBtn);
    await vi.waitFor(() => {
      expect(onRestore).toHaveBeenCalledWith(revisions[0], { text: 'Earlier version text' });
    });
  });
});

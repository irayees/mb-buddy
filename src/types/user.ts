export type UserRole = 'scout' | 'counselor' | 'parent' | 'other' | 'admin';

export const USER_ROLE_OPTIONS: Array<{
  value: UserRole;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'scout',
    label: 'Scout',
    shortLabel: 'Scout',
    description: 'Track merit badge requirements, fill out digital workbooks, and connect with your Counselor.',
  },
  {
    value: 'counselor',
    label: 'Merit Badge Counselor',
    shortLabel: 'Counselor',
    description: 'Manage connected Scouts, review progress, and comment once Two-Deep Leadership is active.',
  },
  {
    value: 'parent',
    label: 'Parent / Guardian',
    shortLabel: 'Parent',
    description: 'Participate in Two-Deep Leadership threads and monitor your Scout’s merit badge communications.',
  },
  {
    value: 'other',
    label: 'Other Adult Leader',
    shortLabel: 'Adult Leader',
    description: 'Scoutmaster, Assistant Scoutmaster, Committee Chair, or Advancement Chair supporting Two-Deep Leadership.',
  },
];

export interface CoAdultParticipant {
  uid?: string;
  email: string;
  name: string;
  roleLabel: string;
  status: 'copied';
  addedByUid: string;
  addedAt: string;
}

export interface CounselorConnection {
  id: string;
  scoutUid: string;
  scoutName: string;
  scoutEmail: string;
  scoutMemberId: string;
  counselorUid: string;
  counselorName: string;
  counselorEmail: string;
  counselorMemberId?: string;
  badgeIds?: string[];
  badgeNames?: string[];
  assignedBadgeIds?: string[];
  assignedBadgeNames?: string[];
  status: 'pending' | 'active' | 'declined';
  connectionMethod: 'instant_name_match' | 'member_id_request';
  twoDeepVerified: boolean;
  coAdults: CoAdultParticipant[];
  coAdultUids: string[];
  coAdultEmails: string[];
  createdAt?: any;
  updatedAt?: any;
}

export interface RequirementComment {
  id: string;
  connectionId: string;
  scoutUid: string;
  badgeId: string;
  badgeName: string;
  requirementId: string;
  requirementLabel: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  authorRoleLabel: string;
  body: string;
  createdAt?: any;
}

export interface InboxNotification {
  id: string;
  recipientUid: string;
  type: 'connection_request' | 'connection_accepted' | 'two_deep_added' | 'new_comment';
  title: string;
  body: string;
  connectionId?: string;
  scoutUid?: string;
  badgeId?: string;
  requirementId?: string;
  actorName: string;
  actorRoleLabel: string;
  read: boolean;
  createdAt?: any;
}

export interface ScoutProfile {
  role?: UserRole;
  isAdmin?: boolean;
  isHiddenAdmin?: boolean;
  uid: string;
  firstName: string;
  lastName?: string;
  email: string;
  troopNumber?: string;
  council?: string;
  memberId?: string;
  taughtBadges?: string[];
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

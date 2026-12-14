export interface ScoutProfile {
  uid: string;
  firstName: string;
  lastName?: string;
  email: string;
  troopNumber?: string;
  council?: string;
  memberId?: string;
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const VALID_USER_STATUSES = ['ENABLED', 'DISABLED'] as const;
export type UserStatus = typeof VALID_USER_STATUSES[number];

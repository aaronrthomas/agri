import { RoleName } from './enums';

export * from './enums';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: RoleName;
  jti: string;
  tokenExp: number;
  operatorId?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export type PaginationQuery = {
  page: number;
  limit: number;
  skip: number;
};

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  meta?: Record<string, unknown>;
  errors?: unknown;
}

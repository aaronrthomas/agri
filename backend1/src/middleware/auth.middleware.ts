import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { queryOne } from '../config/db';
import { RoleName } from '../types/enums';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

interface JwtPayload {
  sub: string;
  username: string;
  fullName: string;
  role: RoleName;
  jti: string;
  exp: number;
  operatorId?: string | null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedError('Access token is empty');
    }

    let payload: JwtPayload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        issuer: env.JWT_ISSUER,
      }) as JwtPayload;
    } catch {
      throw new UnauthorizedError('Invalid or expired access token');
    }

    if (!payload.jti || !payload.sub) {
      throw new UnauthorizedError('Malformed access token');
    }

    // Check server-side logout revocation list
    const revoked = await queryOne(
      'SELECT 1 FROM revoked_tokens WHERE jti = $1',
      [payload.jti],
    );
    if (revoked) {
      throw new UnauthorizedError('Token has been revoked. Please login again.');
    }

    // Ensure user still exists and is active
    const user = await queryOne<{
      id: string;
      username: string;
      full_name: string;
      is_active: boolean;
      role_name: RoleName;
      operator_id: string | null;
    }>(
      `SELECT u.id, u.username, u.full_name, u.is_active, r.name AS role_name, o.id AS operator_id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN operators o ON o.user_id = u.id
       WHERE u.id = $1`,
      [payload.sub],
    );

    if (!user || !user.is_active) {
      throw new UnauthorizedError('User account is inactive or no longer exists');
    }

    req.user = {
      id: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role_name,
      jti: payload.jti,
      tokenExp: payload.exp,
      operatorId: user.operator_id ?? null,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

export function authorize(...allowedRoles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError());
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(`Role ${req.user.role} is not authorized to access this resource`),
      );
    }
    return next();
  };
}

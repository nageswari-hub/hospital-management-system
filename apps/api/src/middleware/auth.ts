import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, type UserRole } from '../models/User.js';

export interface AuthPayload {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  doctorId?: string;
  patientId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Missing or invalid Authorization header' },
    });
    return;
  }

  const token = header.slice(7).trim();
  let decoded: AuthPayload;
  try {
    decoded = jwt.verify(token, env.jwtSecret) as AuthPayload;
  } catch {
    res.status(401).json({
      error: { code: 'TOKEN_EXPIRED', message: 'Session expired or token invalid' },
    });
    return;
  }

  try {
    const user = await User.findById(decoded.userId).select('email fullName role status').lean();
    if (!user || user.status !== 'ACTIVE') {
      res.status(401).json({
        error: { code: 'SESSION_INVALID', message: 'Account is inactive or no longer exists' },
      });
      return;
    }
    req.user = {
      ...decoded,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: `Role '${req.user.role}' does not have permission for this operation`,
        },
      });
      return;
    }
    next();
  };
}

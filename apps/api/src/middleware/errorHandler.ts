import type { Request, Response, NextFunction } from 'express';

export class ApiError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      error: { code: err.code, message: err.message },
    });
    return;
  }

  const e = err as { code?: number; message?: string; name?: string };
  if (e?.code === 11000) {
    res.status(409).json({
      error: { code: 'DUPLICATE_KEY', message: 'A record with this unique identifier already exists.' },
    });
    return;
  }
  if (e?.name === 'CastError') {
    res.status(400).json({
      error: { code: 'INVALID_ID', message: 'Invalid resource identifier format.' },
    });
    return;
  }

  console.error('[API Error]', err);
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: e?.message || 'Unexpected server error' },
  });
}

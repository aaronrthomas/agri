import { Response } from 'express';
import { ApiResponse } from '../types';

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'Success',
  statusCode = 200,
  meta?: Record<string, unknown>,
) {
  const payload: ApiResponse<T> = { success: true, message, data };
  if (meta) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

export function sendCreated<T>(res: Response, data: T, message = 'Created successfully') {
  return sendSuccess(res, data, message, 201);
}

export function sendPaginated<T>(
  res: Response,
  items: T[],
  total: number,
  page: number,
  limit: number,
  message = 'Fetched successfully',
) {
  return sendSuccess(res, items, message, 200, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}

export function parsePagination(query: Record<string, unknown>): { page: number; limit: number; skip: number } {
  const limit = Math.min(500, Math.max(1, Number(query.limit) || 20));
  const offset = Math.max(0, Math.floor(Number(query.offset)) || 0);
  const page = offset ? Math.floor(offset / limit) + 1 : Math.max(1, Number(query.page) || 1);
  return { page, limit, skip: offset || (page - 1) * limit };
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toNum(value: unknown, fallback = 0): number {
  if (value === null || value === undefined) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

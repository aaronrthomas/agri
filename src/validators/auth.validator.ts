import { z } from 'zod';
import { Language, RoleName } from '../types/enums';

export const loginSchema = z.object({
  username: z.string().min(1, 'Username or mobile number is required'),
  password: z.string().min(1, 'Password is required'),
});

export const createUserSchema = z.object({
  fullName: z.string().min(2).max(150),
  username: z.string().min(3).max(80).regex(/^[a-zA-Z0-9_.-]+$/),
  email: z.string().email().optional().nullable(),
  mobileNumber: z.string().min(10).max(15),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.nativeEnum(RoleName),
  language: z.nativeEnum(Language).default(Language.HI),
});

export const updateUserSchema = z.object({
  fullName: z.string().min(2).max(150).optional(),
  email: z.string().email().optional().nullable(),
  mobileNumber: z.string().min(10).max(15).optional(),
  role: z.nativeEnum(RoleName).optional(),
  language: z.nativeEnum(Language).optional(),
  isActive: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

export const adminResetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

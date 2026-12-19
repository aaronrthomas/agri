import { Router } from 'express';
import { RoleName } from '../types/enums';
import { authService } from '../services/auth.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { authRateLimiter } from '../middleware/rateLimit.middleware';
import {
  adminResetPasswordSchema,
  changePasswordSchema,
  createUserSchema,
  loginSchema,
  updateUserSchema,
} from '../validators/auth.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();

router.post(
  '/login',
  authRateLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const result = await authService.login(req.body.username, req.body.password, {
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return sendSuccess(res, result, 'Login successful');
  }),
);

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    await authService.logout(req.user!.jti, req.user!.id, req.user!.tokenExp);
    return sendSuccess(res, null, 'Logged out successfully');
  }),
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const profile = await authService.getProfile(req.user!.id);
    return sendSuccess(res, profile);
  }),
);

router.post(
  '/change-password',
  authenticate,
  validate({ body: changePasswordSchema }),
  asyncHandler(async (req, res) => {
    await authService.changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword);
    return sendSuccess(res, null, 'Password changed successfully');
  }),
);

router.get(
  '/roles',
  authenticate,
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (_req, res) => {
    const roles = await authService.listRoles();
    return sendSuccess(res, roles);
  }),
);

router.get(
  '/users',
  authenticate,
  authorize(RoleName.ADMIN),
  asyncHandler(async (_req, res) => {
    const users = await authService.listUsers();
    return sendSuccess(res, users);
  }),
);

router.post(
  '/users',
  authenticate,
  authorize(RoleName.ADMIN),
  validate({ body: createUserSchema }),
  asyncHandler(async (req, res) => {
    const user = await authService.createUser(req.body, req.user!.id);
    return sendCreated(res, user, 'User created successfully');
  }),
);

router.patch(
  '/users/:id',
  authenticate,
  authorize(RoleName.ADMIN),
  validate({ body: updateUserSchema }),
  asyncHandler(async (req, res) => {
    const user = await authService.updateUser(req.params.id, req.body, req.user!.id);
    return sendSuccess(res, user, 'User updated successfully');
  }),
);

router.post(
  '/users/:id/reset-password',
  authenticate,
  authorize(RoleName.ADMIN),
  validate({ body: adminResetPasswordSchema }),
  asyncHandler(async (req, res) => {
    await authService.adminResetPassword(req.params.id, req.body.newPassword, req.user!.id);
    return sendSuccess(res, null, 'Password reset successfully');
  }),
);

export default router;

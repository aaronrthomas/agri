import { Router } from 'express';
import { RoleName } from '../types/enums';
import { bookingService } from '../services/booking.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  cancelBookingSchema,
  createBookingSchema,
  createRateCardSchema,
  overridePrioritySchema,
  updateBookingSchema,
} from '../validators/operations.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendPaginated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

// Rental Services & Rate Cards
router.get(
  '/services',
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await bookingService.listServices());
  }),
);

router.get(
  '/rate-cards',
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await bookingService.listRateCards(req.query.rentalServiceId as string | undefined));
  }),
);

router.post(
  '/rate-cards',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: createRateCardSchema }),
  asyncHandler(async (req, res) => {
    return sendCreated(res, await bookingService.createRateCard(req.body, req.user!.id), 'Rate card created');
  }),
);

// Bookings
router.get(
  '/upcoming',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await bookingService.getUpcomingBookings());
  }),
);

router.get(
  '/pending',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await bookingService.getPendingBookings());
  }),
);

router.get(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT, RoleName.OPERATOR),
  asyncHandler(async (req, res) => {
    const result = await bookingService.listBookings(req.query as Record<string, unknown>, req.user!);
    return sendPaginated(res, result.items, result.total, result.page, result.limit);
  }),
);

router.get(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT, RoleName.OPERATOR),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await bookingService.getBookingById(req.params.id));
  }),
);

router.post(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: createBookingSchema }),
  asyncHandler(async (req, res) => {
    return sendCreated(res, await bookingService.createBooking(req.body, req.user!.id), 'Booking created');
  }),
);

router.patch(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: updateBookingSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await bookingService.updateBooking(req.params.id, req.body, req.user!.id));
  }),
);

router.post(
  '/:id/override-priority',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: overridePrioritySchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(
      res,
      await bookingService.overridePriority(req.params.id, req.body.priorityScore, req.body.reason, req.user!.id),
      'Booking priority overridden with audit log',
    );
  }),
);

router.post(
  '/:id/cancel',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: cancelBookingSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(
      res,
      await bookingService.cancelBooking(req.params.id, req.body.reason, req.user!.id),
      'Booking cancelled',
    );
  }),
);

export default router;

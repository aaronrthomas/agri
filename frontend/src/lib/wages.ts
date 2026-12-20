import type { WageType } from '@/types';

export const WAGE_UNITS: Record<WageType, string> = { HOURLY: 'hour', DAILY: 'day', MONTHLY_SALARY: 'month' };

/** Backend field that holds the rate for each way of paying */
export const WAGE_FIELDS: Record<WageType, string> = {
  HOURLY: 'hourlyWage',
  DAILY: 'dailyWage',
  MONTHLY_SALARY: 'baseSalary',
};

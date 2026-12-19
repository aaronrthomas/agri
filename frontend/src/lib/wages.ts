import type { WageType } from '@/types';

export const WAGE_FIELDS: Record<WageType, 'baseSalary' | 'hourlyWage' | 'dailyWage'> = {
  MONTHLY_SALARY: 'baseSalary',
  HOURLY: 'hourlyWage',
  DAILY: 'dailyWage',
};

export const WAGE_UNITS: Record<WageType, string> = {
  MONTHLY_SALARY: 'month',
  HOURLY: 'hour',
  DAILY: 'day',
};

'use client';

const statusClassMap: Record<string, string> = {
  'In progress': 'progress',
  'In Progress': 'progress',
  Scheduled: 'scheduled',
  Available: 'available',
  'In Use': 'in-use',
  'Maintenance Due': 'maintenance',
  'Under Repair': 'repair',
  Active: 'available',
  'Payment due': 'maintenance',
  Pending: 'pending',
  Confirmed: 'confirmed',
  Completed: 'completed',
  Cancelled: 'cancelled',
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`status-pill ${statusClassMap[status] || 'neutral'}`}>
      <span />
      {status}
    </span>
  );
}

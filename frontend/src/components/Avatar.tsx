'use client';

export function Avatar({ initials, extra = '' }: { initials: string; extra?: string }) {
  return <span className={`avatar ${extra}`}>{initials}</span>;
}

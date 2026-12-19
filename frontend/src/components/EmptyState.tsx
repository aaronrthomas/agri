'use client';

import React from 'react';
import { Icon } from './Icon';

export function EmptyState({
  title,
  copy,
  action,
}: {
  title: string;
  copy: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <Icon name="inbox" />
      <h3>{title}</h3>
      <p>{copy}</p>
      {action}
    </div>
  );
}

import {
  CheckCircleIcon,
  ClockIcon,
  PackageIcon,
  XIcon,
} from '@phosphor-icons/react';

import { PriceTag, type TagKind } from './kit';

export const TYPE_LABEL: Record<string, string> = {
  walk_in: 'Walk-In',
  pre_scheduled: 'Pre-Scheduled',
  on_demand: 'On-Demand',
};

/** The booking type chip, in the apps' type colours. */
export function TypeChip({ type }: { type: string }) {
  return <span className={`type ty-${type}`}>{TYPE_LABEL[type] ?? type}</span>;
}

const STATUS: Record<string, [TagKind, typeof CheckCircleIcon, string]> = {
  pending: ['wait', ClockIcon, 'Waiting for store'],
  payment_required: ['wait', ClockIcon, 'Waiting payment'],
  active: ['own', PackageIcon, 'Active'],
  completed: ['ok', CheckCircleIcon, 'Completed'],
  declined: ['neu', XIcon, 'Declined'],
  cancelled: ['neu', XIcon, 'Cancelled'],
  expired: ['neu', XIcon, 'Expired'],
};

export function BookingStatusTag({ status }: { status: string }) {
  const [kind, icon, label] = STATUS[status] ?? ['neu', ClockIcon, status];
  return (
    <PriceTag kind={kind} icon={icon}>
      {label}
    </PriceTag>
  );
}

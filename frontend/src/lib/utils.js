import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatNumber(num) {
  return new Intl.NumberFormat('en-US').format(Number(num) || 0);
}

export function formatDate(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const EVENT_TYPES = [
  'Webinar',
  'Open House',
  'Virtual Information Session',
  'Campus Tour',
  'Workshop',
];

export const PROGRAMS = [
  'Online MBA',
  'MS Computer Science',
  'BBA',
  'Data Science',
  'Engineering',
];

export const TIME_ZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'UTC',
  'Europe/London',
  'Asia/Kolkata',
];

export function statusBadgeVariant(status) {
  switch (status) {
    case 'Launched':
    case 'Approved':
    case 'Ready to Launch':
      return 'success';
    case 'Plan Approved':
    case 'Assets Generated':
      return 'info';
    case 'In Review':
    case 'Pending Review':
    case 'Plan Ready':
      return 'warning';
    case 'Rejected':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function humanizeAction(action) {
  return String(action || '')
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

import type { Booking, ServiceItem } from '../types/salon';

export function getLocalTodayStr(): string {
  return new Date().toLocaleDateString('en-CA');
}

export function formatSlot12h(hhmm: string): string {
  const [hStr, mStr] = (hhmm || '09:00').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatShortTime(hhmm: string): string {
  const [hStr, mStr] = (hhmm || '09:00').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')}`;
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0][0] || 'U').toUpperCase();
}

export function getSingleInitial(name: string): string {
  return (name || 'S').trim().charAt(0).toUpperCase();
}

export function getAvatarColorClass(index: number): string {
  const palette = [
    'bg-[#7C5DFA] text-white',
    'bg-[#3B9DF8] text-white',
    'bg-[#F97316] text-white',
    'bg-[#10B981] text-white',
    'bg-[#EC4899] text-white',
  ];
  return palette[Math.abs(index) % palette.length];
}

export function getServiceVisualTag(service: ServiceItem): {
  bg: string;
  text: string;
  symbol: string;
} {
  const n = service.name.toLowerCase();
  if (n.includes('beard') && !n.includes('haircut')) {
    return { bg: 'bg-amber-100', text: 'text-amber-700', symbol: '🧔' };
  }
  if (n.includes('facial') || n.includes('skin')) {
    return { bg: 'bg-orange-100', text: 'text-orange-700', symbol: '✨' };
  }
  if (n.includes('colour') || n.includes('color')) {
    return { bg: 'bg-rose-100', text: 'text-rose-700', symbol: '🎨' };
  }
  if (n.includes('spa') || n.includes('wash')) {
    return { bg: 'bg-sky-100', text: 'text-sky-700', symbol: '💧' };
  }
  return { bg: 'bg-purple-100', text: 'text-[#6C3BF5]', symbol: '✂️' };
}

export function daysSinceDate(dateStr?: string | null): number {
  if (!dateStr) return 0;
  const past = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(past.getTime())) return 0;
  const now = new Date();
  const diff = Math.floor((now.getTime() - past.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

export function isSlotInPastForDate(dateStr: string, slotTime: string): boolean {
  const todayStr = getLocalTodayStr();
  if (dateStr < todayStr) return true;
  if (dateStr > todayStr) return false;
  const [h, m] = slotTime.split(':').map(Number);
  const now = new Date();
  const slotMins = (h || 0) * 60 + (m || 0);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  return slotMins <= nowMins;
}

export function cleanDisplayName(name?: string | null): string {
  return (name || '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatServiceCombo(names: string[]): string {
  const parts: string[] = [];
  for (const raw of names) {
    const pieces = raw.split('+').map((p) => p.trim()).filter(Boolean);
    for (const piece of pieces) {
      if (!parts.some((existing) => existing.toLowerCase() === piece.toLowerCase())) {
        parts.push(piece);
      }
    }
  }
  return parts.join(' + ');
}

export function normalizeTimesInText12h(text: string): string {
  if (!text) return '';
  return text
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\s*(बजे|baje)?(?!\s*(AM|PM))/gi, (_match, hStr, mStr) => {
      return formatSlot12h(`${String(hStr).padStart(2, '0')}:${mStr}`);
    });
}

export interface BookingQueueEta {
  aheadCount: number;
  waitMinutes: number;
  expectedTime12h: string;
  label: string;
}

function getBookingSortKey(b: Booking): string {
  return `${b.slot_time || '00:00'}-${String(b.token_number).padStart(4, '0')}`;
}

export function computeBookingQueueEta(
  booking: Booking,
  allBookings: Booking[],
  activeBarberCount: number,
  nowMs: number = Date.now()
): BookingQueueEta {
  if (booking.status === 'IN_PROGRESS') {
    return {
      aheadCount: 0,
      waitMinutes: 0,
      expectedTime12h: 'Abhi Chair Par',
      label: 'Abhi chal raha',
    };
  }
  if (booking.status !== 'WAITING') {
    return {
      aheadCount: 0,
      waitMinutes: 0,
      expectedTime12h: formatSlot12h(booking.slot_time),
      label: booking.status === 'COMPLETED' ? 'Ho gaya' : 'Cancelled',
    };
  }

  const dayActive = allBookings.filter(
    (b) => b.booking_date === booking.booking_date && b.status !== 'CANCELLED'
  );
  const myKey = getBookingSortKey(booking);
  const aheadAll = dayActive.filter(
    (b) => b.status === 'WAITING' && b.id !== booking.id && getBookingSortKey(b) < myKey
  );

  const isSameBarber =
    booking.booking_preference === 'SPECIFIC_STAFF' ||
    booking.booking_preference === 'OWNER_PREFERRED';

  const relevantAhead = isSameBarber
    ? aheadAll.filter((b) => b.barber_id === booking.barber_id)
    : aheadAll;

  const barberBusyNow = isSameBarber
    ? dayActive.some((b) => b.barber_id === booking.barber_id && b.status === 'IN_PROGRESS')
    : dayActive.filter((b) => b.status === 'IN_PROGRESS').length >= Math.max(1, activeBarberCount);

  const aheadDurationMins = relevantAhead.reduce((sum, b) => {
    const svcMins = b.services?.reduce((s, sv) => s + Number(sv.duration_minutes || 15), 0) || 15;
    return sum + svcMins;
  }, 0);

  const chairDivisor = isSameBarber ? 1 : Math.max(1, activeBarberCount);
  const queueWorkMins =
    relevantAhead.length > 0 || barberBusyNow
      ? Math.round(aheadDurationMins / chairDivisor + (barberBusyNow ? 10 : 0))
      : 0;

  const [hStr, mStr] = (booking.slot_time || '09:00').split(':');
  const slotTarget = new Date(`${booking.booking_date}T00:00:00`);
  slotTarget.setHours(Number(hStr) || 0, Number(mStr) || 0, 0, 0);
  const minsUntilSlot = Math.max(0, Math.round((slotTarget.getTime() - nowMs) / 60000));

  const waitMinutes = Math.max(minsUntilSlot, queueWorkMins);
  const expectedDate = new Date(nowMs + waitMinutes * 60000);
  const expectedHHMM = `${String(expectedDate.getHours()).padStart(2, '0')}:${String(
    expectedDate.getMinutes()
  ).padStart(2, '0')}`;
  const expectedTime12h = formatSlot12h(expectedHHMM);

  let label = 'Abhi Ready';
  if (waitMinutes > 0 && waitMinutes < 60) {
    label = `~${waitMinutes}m · ${expectedTime12h}`;
  } else if (waitMinutes >= 60) {
    const hrs = Math.floor(waitMinutes / 60);
    const rem = waitMinutes % 60;
    label = rem > 0 ? `~${hrs}h ${rem}m · ${expectedTime12h}` : `~${hrs}h · ${expectedTime12h}`;
  }

  return {
    aheadCount: relevantAhead.length,
    waitMinutes,
    expectedTime12h,
    label,
  };
}

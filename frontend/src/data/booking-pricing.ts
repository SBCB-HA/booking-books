// Giá theo lượt, áp dụng chung cho mọi phòng. Backend quyết định giá khi tạo booking.
export const BOOKING_PRICE_TIERS = [
  { maxMinutes: 120, amount: 100_000, label: '30 phút – 2 giờ' },
  { maxMinutes: 240, amount: 250_000, label: 'Trên 2 – 4 giờ' },
  { maxMinutes: 720, amount: 400_000, label: 'Trên 4 – 12 giờ' },
] as const;

export function calculateBookingAmount(durationMinutes: number): number {
  if (!Number.isInteger(durationMinutes) || durationMinutes < 30 || durationMinutes > 720 || durationMinutes % 15 !== 0) {
    throw new RangeError('Thời lượng phải từ 30 đến 720 phút và là bội số của 15');
  }

  for (const tier of BOOKING_PRICE_TIERS) {
    if (durationMinutes <= tier.maxMinutes) return tier.amount;
  }

  throw new RangeError('Thời lượng không được hỗ trợ');
}

export const BOOKING_DURATION_OPTIONS = Array.from({ length: 47 }, (_, index) => {
  const minutes = 30 + index * 15;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  const label = hours === 0 ? `${minutes} phút` : remainder === 0 ? `${hours} giờ` : `${hours} giờ ${remainder} phút`;
  return { minutes, label };
});

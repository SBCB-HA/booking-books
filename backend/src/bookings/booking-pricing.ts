// Giá cố định theo thời lượng, áp dụng chung cho mọi phòng khi tạo booking mới.
export function calculateBookingAmount(durationMinutes: number): number {
  if (
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 30 ||
    durationMinutes > 720 ||
    durationMinutes % 15 !== 0
  ) {
    throw new RangeError('Thời lượng phải từ 30 đến 720 phút và là bội số của 15');
  }

  if (durationMinutes <= 120) return 100_000;
  if (durationMinutes <= 240) return 250_000;
  return 400_000;
}

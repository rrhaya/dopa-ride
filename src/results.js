export function compareTime(time, best) {
  if (!best) return '初完走！'
  if (time === best) return '自己ベストと同タイム'
  // Match the two displayed times while preserving full precision for records.
  const gap = Math.abs(Number(time.toFixed(2)) - Number(best.toFixed(2)))
  const seconds = gap < 0.005 ? '0.01秒未満' : gap.toFixed(2) + '秒'
  return time < best ? '自己ベストを' + seconds + '更新' : '自己ベストまであと' + seconds
}

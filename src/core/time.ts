function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatRelativeTime(ms: number, now: number = Date.now()): string {
  const diff = now - ms;
  if (diff < 60_000) {
    return '刚刚';
  }
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) {
    return `${minutes} 分钟前`;
  }
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 24) {
    return `${hours} 小时前`;
  }
  const days = Math.floor(diff / 86_400_000);
  if (days < 7) {
    return `${days} 天前`;
  }
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

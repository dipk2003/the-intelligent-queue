export const time = (n: number) =>
  new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }).format(n);
export const minutes = (from: number, now: number) =>
  Math.max(0, Math.floor((now - from) / 60000));

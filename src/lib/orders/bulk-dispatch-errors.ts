/** Strip legacy API blobs like ``ErrorDetail(string='…', code='…')`` from a courier send's error. */
export function humanizeBulkDispatchError(message: string): string {
  const s = message.trim();
  if (!s.includes("ErrorDetail(string=")) return s;
  const m = s.match(/ErrorDetail\(string=['"]([^'"]*)['"]/);
  return (m?.[1] ?? s).trim();
}

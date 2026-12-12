// Era times may be seconds since network genesis or absolute Unix seconds.
export function eraTimeToUnix(time: number, systemStart: number): number {
  return time < systemStart ? systemStart + time : time;
}

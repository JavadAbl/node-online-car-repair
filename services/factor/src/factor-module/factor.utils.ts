// Legacy app.utils.ts carried over (factor number generator + percentOf).
// `pause` lives in @car-repair/common.

export function generateFactorNumber() {
  return `FACTOR-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

export function percentOf(value: number, percent: number) {
  return (value * percent) / 100;
}

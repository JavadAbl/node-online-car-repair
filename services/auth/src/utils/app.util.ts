import { createHash } from "crypto";

export { pause } from "@car-repair/common";

export function isMobileNumber(mobile: string) {
  const iranMobileRegex = /^09[0-3]\d{8}$/;
  return iranMobileRegex.test(mobile);
}

export function isEmptyObj(obj: any) {
  if (!obj) return true;
  return Object.keys(obj).length === 0;
}

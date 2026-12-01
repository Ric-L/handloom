export const MIN_APPLICANT_AGE = 14;
export const MAX_APPLICANT_AGE = 45;

export interface DobBounds {
  minDate: string; // YYYY-MM-DD (oldest eligible DOB: age 45)
  maxDate: string; // YYYY-MM-DD (youngest eligible DOB: age 14)
  minYear: number;
  maxYear: number;
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Computes inclusive ISO date bounds [minDate, maxDate] for ages 14..45 as of today.
 */
export function getEligibleDobBounds(
  minAge = MIN_APPLICANT_AGE,
  maxAge = MAX_APPLICANT_AGE
): DobBounds {
  const now = new Date();
  const maxD = new Date(now.getFullYear() - minAge, now.getMonth(), now.getDate());
  // Born (maxAge + 1) years + 1 day ago is still `maxAge` years old today
  const minD = new Date(now.getFullYear() - (maxAge + 1), now.getMonth(), now.getDate() + 1);

  return {
    minDate: toISODate(minD),
    maxDate: toISODate(maxD),
    minYear: minD.getFullYear(),
    maxYear: maxD.getFullYear(),
  };
}

/**
 * Computes exact completed age in years for a YYYY-MM-DD date string.
 */
export function computeAgeFromISO(iso: string): number | null {
  const clean = iso.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const [yStr, mStr, dStr] = clean.split("-");
  const y = Number(yStr);
  const m = Number(mStr) - 1;
  const d = Number(dStr);
  const dt = new Date(y, m, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m || dt.getDate() !== d) return null;

  const now = new Date();
  let age = now.getFullYear() - y;
  const mDiff = now.getMonth() - m;
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < d)) {
    age--;
  }
  return age;
}

/**
 * Returns a human-readable validation error if the DOB is missing, invalid,
 * or outside the 14–45 year eligibility criteria; otherwise returns null.
 */
export function validateEligibleDob(
  iso: string,
  minAge = MIN_APPLICANT_AGE,
  maxAge = MAX_APPLICANT_AGE
): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) {
    return "Please select a valid Date of Birth.";
  }
  const age = computeAgeFromISO(iso);
  if (age === null || age < minAge || age > maxAge) {
    return `Applicants must be between ${minAge} and ${maxAge} years old.`;
  }
  return null;
}

/** Fuzzy match between profile full_name and a submitted display name (data entry / PDF). */
export function adminIndividualNamesMatch(profileName: string, submittedName: string): boolean {
  const a = profileName.trim().toLowerCase();
  const b = submittedName.trim().toLowerCase();
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

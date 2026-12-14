export function isApprovedLister(user) {
  if (!user) return false;
  if (user.role === 'vendor') return true;
  if (user.accountType === 'lister' && user.vendorProfile?.status === 'approved') return true;
  return user.vendorProfile?.status === 'approved';
}

export function isPendingLister(user) {
  return user?.vendorProfile?.status === 'pending';
}

export function isSeeker(user) {
  return Boolean(user) && !isApprovedLister(user);
}

/** Operator details come from the environment, never from the repository. */
export const legal = {
  name: process.env.NEXT_PUBLIC_LEGAL_NAME ?? "",
  address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS ?? "",
  email: process.env.NEXT_PUBLIC_LEGAL_EMAIL ?? "",
};
export const hasLegal = Boolean(legal.name && legal.address && legal.email);

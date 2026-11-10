import bcrypt from "bcryptjs";

const ROUNDS = 12;
// Compared against when the account does not exist, so response time doesn't reveal it.
const DUMMY_HASH = bcrypt.hashSync("meditrap-dummy-password", ROUNDS);

export const hashPassword = (plain: string) => bcrypt.hash(plain, ROUNDS);

export async function verifyPassword(plain: string, hash: string | undefined | null): Promise<boolean> {
  const ok = await bcrypt.compare(plain, hash ?? DUMMY_HASH);
  return Boolean(hash) && ok;
}

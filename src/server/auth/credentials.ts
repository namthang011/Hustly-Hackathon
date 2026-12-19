import { demoUsers } from "../../domain/demo-users";
import { portals } from "../../domain/portals";
import { verifyPassword } from "./password";
export async function authenticate(username: string, password: string) {
  const user = demoUsers.find(
    (u) => portals[u.role].username === username.trim().toLowerCase(),
  );
  if (!user) return null;
  const encoded = process.env[`DEMO_${user.role}_PASSWORD_HASH`];
  if (!encoded || !(await verifyPassword(password, encoded))) return null;
  return user;
}

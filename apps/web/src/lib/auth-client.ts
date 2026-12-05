// Customer sign-in (Better Auth). Requests go to /api/auth/* on this site, which Next forwards to the Express API.
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();
export const { useSession, signIn, signUp, signOut } = authClient;

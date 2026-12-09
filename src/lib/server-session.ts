import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getConfiguredOwnerEmail, isOwnerEmail } from "@/lib/owner-auth";

export interface VerifiedOwner {
  id: string;
  email: string;
  name: string;
}

export async function getVerifiedOwnerSession(): Promise<VerifiedOwner | null> {
  if (!auth) return null;
  const configuredOwner = getConfiguredOwnerEmail();
  if (!configuredOwner) return null;

  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const user = session?.user;
    if (!user || !isOwnerEmail(user.email, configuredOwner)) {
      return null;
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
    };
  } catch {
    return null;
  }
}

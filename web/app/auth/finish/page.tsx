import type { Metadata } from "next";

import AuthFinish from "@/components/AuthFinish";
import { getCopy, t } from "@/lib/data";
import { authErrors } from "@/lib/auth/copy";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "auth_title"), robots: { index: false } };

// Return address for the email sign-in link and LINE login (lib/auth/firebase.ts).
export default function AuthFinishPage() {
  return (
    <AuthFinish
      text={{
        finishing: t(copy, "auth_finishing"),
        done: t(copy, "auth_done"),
        confirm_email: t(copy, "auth_confirm_email"),
        confirm: t(copy, "auth_confirm"),
        email_placeholder: t(copy, "auth_email_placeholder"),
        back_home: t(copy, "auth_back_home"),
        nothing: t(copy, "auth_nothing"),
        errors: authErrors(copy),
      }}
    />
  );
}

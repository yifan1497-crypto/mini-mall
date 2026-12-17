import { SiteFooter } from "@/components/store/site-footer";
import { SiteHeader } from "@/components/store/site-header";
import { getSession } from "@/lib/auth-guards";

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const session = await getSession();
  const user = session
    ? {
        name: session.user.name,
        email: session.user.email,
        role: session.user.role ?? "USER",
      }
    : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader user={user} />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}

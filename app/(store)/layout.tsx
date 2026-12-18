import { SiteFooter } from "@/components/store/site-footer";
import { SiteHeader } from "@/components/store/site-header";
import { getSession } from "@/lib/auth-guards";
import { getCartItemCountForUser } from "@/lib/cart-operations";

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const session = await getSession();
  const user = session
    ? {
        name: session.user.name,
        email: session.user.email,
        role: session.user.role ?? "USER",
      }
    : null;
  const cartItemCount = session
    ? await getCartItemCountForUser(session.user.id)
    : 0;

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader user={user} cartItemCount={cartItemCount} />
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-[calc(100dvh-4rem)] flex-1 outline-none"
      >
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

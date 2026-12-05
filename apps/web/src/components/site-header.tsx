"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, type Me } from "@/lib/api";
import { signIn, signOut, signUp, useSession } from "@/lib/auth-client";
import { Avatar } from "./avatar";
import { BrandMark } from "./brand-mark";
import { ChevronDownIcon, RocketIcon } from "./icons";

type AuthMode = "signin" | "signup";
const OPEN_AUTH = "dataimplus:open-auth";
// Set just before logging in, so the page can send the person on afterwards (survives Google's redirect).
const JUST_LOGGED_IN = "dataimplus-just-logged-in";

// Lets other components (e.g. the hero's "Create account" button) open the sign-in dialog.
export function openAuth(mode: AuthMode) {
  window.dispatchEvent(new CustomEvent<AuthMode>(OPEN_AUTH, { detail: mode }));
}

export function SiteHeader() {
  const pathname = usePathname();
  const [authOpen, setAuthOpen] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const { data: session, isPending: sessionLoading } = useSession();
  const user = session?.user;

  // Wallet balance (0 when logged out) and whether this person may see the Admin link.
  const [me, setMe] = useState<Me | null>(null);
  const [hasAdminKey, setHasAdminKey] = useState(false);
  useEffect(() => {
    if (sessionLoading) return;
    setHasAdminKey(Boolean(sessionStorage.getItem("dataimplus-admin-key")));
    api.me().then(setMe).catch(() => setMe(null));
  }, [sessionLoading, user?.id]);
  const balance = user ? me?.wallet.balance ?? 0 : 0;

  // Right after logging in: admins go to the admin panel; customers go to their profile,
  // unless they were in the middle of something (checkout, a product page) where they stay.
  useEffect(() => {
    if (!user || !me?.signedIn || !sessionStorage.getItem(JUST_LOGGED_IN)) return;
    sessionStorage.removeItem(JUST_LOGGED_IN);
    if (me.isAdmin) {
      if (pathname !== "/admin") window.location.href = "/admin";
    } else if (pathname === "/" || pathname === "/dashboard-user") {
      window.location.href = "/profile";
    }
  }, [user, me, pathname]);
  const showAdmin = Boolean((user && me?.isAdmin) || hasAdminKey);

  useEffect(() => {
    if (!authOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAuthOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = "";
    };
  }, [authOpen]);

  function show(nextMode: AuthMode) {
    setMode(nextMode);
    setNotice("");
    setAuthOpen(true);
  }

  async function continueWithGoogle() {
    setBusy(true);
    setNotice("");
    // On success the browser leaves for Google and comes back to the page it was on (e.g. checkout);
    // the effect above then sends admins to /admin and customers to their profile.
    const here = `${window.location.pathname}${window.location.search}`;
    sessionStorage.setItem(JUST_LOGGED_IN, "1");
    const { error } = await signIn.social({ provider: "google", callbackURL: here, errorCallbackURL: here });
    if (error) {
      sessionStorage.removeItem(JUST_LOGGED_IN);
      setBusy(false);
      setNotice(error.code === "PROVIDER_NOT_FOUND" ? "Google sign-in is not set up on the server yet." : error.message ?? "Could not start Google sign-in.");
    }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setBusy(true);
    setNotice("");
    const { error } = mode === "signup"
      ? await signUp.email({ name: String(form.get("name") ?? "").trim(), email, password })
      : await signIn.email({ email, password });
    setBusy(false);
    if (error) return setNotice(error.message ?? "Something went wrong. Please try again.");
    sessionStorage.setItem(JUST_LOGGED_IN, "1");
    setAuthOpen(false);
  }

  useEffect(() => {
    const onOpen = (event: Event) => show((event as CustomEvent<AuthMode>).detail);
    window.addEventListener(OPEN_AUTH, onOpen);
    return () => window.removeEventListener(OPEN_AUTH, onOpen);
  }, []);

  return (
    <>
      <header className="site-header">
        <BrandMark />
        <nav aria-label="Main navigation" className="main-nav">
          <a className={pathname === "/" ? "nav-active" : undefined} href="/">All Item</a>
          <a className="nav-featured" href="https://ipdokan.com/catalog?category=Discount%20Proxy%20Panel" rel="noreferrer" target="_blank">Discount Proxy Panel</a>
          <div className="main-nav-dropdown">
            <button aria-haspopup="true" className="main-nav-services" type="button">Services <ChevronDownIcon className="chevron" /></button>
            <div className="main-nav-menu"><a className={pathname === "/products" ? "nav-active" : undefined} href="/products">Dataimpuls GB</a><a href="/products">Transfer Proxy</a><a href="/products">Top up Proxy</a><a href="/dashboard-user">Proxy dashboard</a></div>
          </div>
          <a className={pathname?.startsWith("/blog") ? "nav-active" : undefined} href="/blog">Blog</a>
          <a href="#contact">Support</a>
          {showAdmin && <a className={pathname === "/admin" ? "nav-active" : undefined} href="/admin">Admin</a>}
        </nav>
        <div className="header-actions">
          <a aria-label={`Wallet balance $${balance.toFixed(2)}`} className="main-wallet" href="/profile" onClick={(e) => { if (!user) { e.preventDefault(); show("signin"); } }} title={user ? "Wallet" : "Log in to use your wallet"}><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3.5" y="6" width="17" height="14" rx="2.2"/><path d="M4 8V5.7A1.7 1.7 0 0 1 5.7 4h12.8M15 12h5.5v4H15a2 2 0 0 1 0-4Z"/><circle cx="15.8" cy="14" r=".5" fill="currentColor" stroke="none"/></svg><span className="main-wallet-balance">${balance.toFixed(2)}</span></a>
          <a aria-label="Shopping cart" className="main-cart" href="/products" title="Shopping cart"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2.5 3.5h2.2l2.5 12.1a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 1.9-1.4l2-7.4H6"/><circle cx="9.5" cy="20" r="1.2"/><circle cx="18" cy="20" r="1.2"/></svg></a>
          {user ? (
            <>
              <a className="login-link header-user" href="/profile" title={`${user.email} · your profile`}><Avatar className="header-avatar" image={user.image} name={user.name || user.email} /><span className="header-user-name">{user.name || user.email}</span></a>
              <button className="login-link auth-text-button header-logout" onClick={() => signOut().then(() => { if (["/profile", "/admin", "/dashboard-user"].includes(pathname ?? "")) window.location.href = "/"; })} type="button">Log out</button>
            </>
          ) : (
            <>
              <button className="login-link auth-text-button" disabled={sessionLoading} onClick={() => show("signin")} type="button">Log in</button>
              <button className="button button-small" disabled={sessionLoading} onClick={() => show("signup")} type="button"><RocketIcon /> Try now</button>
            </>
          )}
        </div>
      </header>
      {authOpen && (
        <div className="auth-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}>
          <section aria-labelledby="auth-title" aria-modal="true" className="auth-modal" role="dialog">
            <button aria-label="Close dialog" className="auth-close" onClick={() => setAuthOpen(false)} type="button">×</button>
            <BrandMark />
            <p className="auth-eyebrow">Your proxy workspace starts here</p>
            <h2 id="auth-title">{mode === "signup" ? "Create your account" : "Welcome back"}</h2>
            <p className="auth-subtitle">{mode === "signup" ? "Sign up to get started with Dataimplus." : "Sign in to continue to your account."}</p>
            <div className="auth-socials">
              <button className="auth-provider" disabled={busy} onClick={continueWithGoogle} type="button"><GoogleMark /> Continue with Google</button>
              <button className="auth-provider" onClick={() => setNotice("Apple sign-in will be connected when credentials are added.")} type="button"><AppleMark /> Continue with Apple</button>
            </div>
            <div className="auth-divider"><span>or continue with email</span></div>
            <form className="auth-form" onSubmit={submitAuth}>
              {mode === "signup" && <label>Full name<input autoComplete="name" name="name" placeholder="Your name" required /></label>}
              <label>Email address<input autoComplete="email" name="email" placeholder="you@example.com" required type="email" /></label>
              <label>Password<input autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} name="password" placeholder="At least 8 characters" required type="password" /></label>
              {mode === "signin" && <button className="auth-forgot" onClick={() => setNotice("Password reset is not available yet. Please contact support.")} type="button">Forgot password?</button>}
              <button className="button auth-submit" disabled={busy} type="submit">{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}</button>
            </form>
            {notice && <p aria-live="polite" className="auth-notice">{notice}</p>}
            <p className="auth-switch">{mode === "signup" ? "Already have an account?" : "New to Dataimplus?"} <button onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setNotice(""); }} type="button">{mode === "signup" ? "Sign in" : "Create an account"}</button></p>
            <p className="auth-terms">By continuing, you agree to our <a href="#terms">Terms</a> and <a href="#privacy">Privacy Policy</a>.</p>
          </section>
        </div>
      )}
      <aside aria-label="Contact shortcuts" className="contact-float">
        <a aria-label="Telegram" className="contact-float-button contact-float-telegram" href="#telegram" title="Telegram"><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M21.7 4.2 18.5 20c-.24 1.12-.9 1.4-1.83.87l-5.07-3.74-2.45 2.36c-.27.27-.5.5-1.02.5l.36-5.16 9.4-8.5c.4-.36-.08-.56-.62-.2L5.65 13.4.65 11.83c-1.09-.34-1.11-1.08.23-1.61L20.43 2.6c.9-.33 1.7.22 1.27 1.6Z"/></svg></a>
        <a aria-label="WhatsApp" className="contact-float-button contact-float-whatsapp" href="#whatsapp" title="WhatsApp"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20.1 11.7a8.1 8.1 0 0 1-12 7.1L4 20l1.2-4a8.1 8.1 0 1 1 14.9-4.3Z"/><path d="M9 8.2c.2-.5.4-.5.7-.5h.5c.2 0 .4 0 .5.4l.7 1.6c.1.3.1.5-.1.7l-.5.6c-.2.2-.2.4 0 .7.5.9 1.2 1.6 2.1 2 .3.2.5.2.7-.1l.7-.8c.2-.3.4-.3.7-.2l1.5.7c.3.2.5.3.5.5 0 .3-.2 1.1-.7 1.5-.5.5-1.1.7-1.8.6-1-.1-2.3-.7-3.5-1.7-1.4-1.2-2.3-2.7-2.6-3.6-.4-1 0-1.8.6-2.4Z"/></svg></a>
        <a aria-label="Live chat" className="contact-float-button contact-float-chat" href="#chat" title="Live chat"><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M12 2.5a9.5 9.5 0 0 0-7.6 15.2L3 22l4.5-1.4A9.5 9.5 0 1 0 12 2.5Z"/></svg></a>
      </aside>
    </>
  );
}

function GoogleMark() {
  return <svg aria-hidden="true" className="auth-brand-icon" viewBox="0 0 24 24"><path fill="#4285F4" d="M21.6 12.23c0-.72-.06-1.42-.18-2.09H12v3.96h5.38a4.6 4.6 0 0 1-2 3.02v2.47h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"/><path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.62-2.41l-3.24-2.47c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.55A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.41 13.96a6 6 0 0 1 0-3.92V7.49H3.06a10 10 0 0 0 0 9.02l3.35-2.55Z"/><path fill="#EA4335" d="M12 5.92c1.47 0 2.79.5 3.83 1.52l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.49l3.35 2.55C7.2 7.68 9.4 5.92 12 5.92Z"/></svg>;
}

function AppleMark() {
  return <svg aria-hidden="true" className="auth-brand-icon auth-apple-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M17.05 12.54c.02 2.15 1.89 2.87 1.91 2.88-.02.05-.3 1.04-.99 2.06-.6.88-1.23 1.76-2.22 1.78-.97.02-1.28-.57-2.39-.57-1.12 0-1.47.55-2.39.59-.96.04-1.69-.95-2.3-1.83-1.25-1.8-2.2-5.08-.92-7.3.64-1.1 1.78-1.8 3.02-1.82.94-.02 1.83.64 2.4.64.57 0 1.65-.79 2.78-.67.47.02 1.8.19 2.66 1.43-.07.04-1.59.93-1.57 2.81ZM15.22 6.97c.5-.6.84-1.43.75-2.26-.73.03-1.61.49-2.13 1.09-.47.53-.88 1.37-.77 2.18.82.06 1.65-.42 2.15-1.01Z"/></svg>;
}

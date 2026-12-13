import type { UserRole } from "./authService";

export const dashboardForRole: Record<UserRole, string> = {
  CUSTOMER: "/customer/dashboard",
  ORGANIZER: "/organizer/dashboard",
  ADMIN: "/admin/dashboard",
};

export function eventDetailsPath(eventId: string): string {
  return `/events/${encodeURIComponent(eventId)}`;
}

export function eventBookingPath(eventId: string): string {
  return `${eventDetailsPath(eventId)}/book`;
}

export function loginPathFor(destination: string): string {
  const params = new URLSearchParams({ returnTo: destination });
  return `/login?${params.toString()}`;
}

export function authorizedReturnTo(value: string | null | undefined, role: UserRole): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f]/.test(value)) return null;
  let destination: URL;
  try { destination = new URL(value, "https://eventsphere.invalid"); } catch { return null; }
  if (destination.origin !== "https://eventsphere.invalid") return null;

  const pathname = destination.pathname;
  const publicEvent = /^\/events\/[A-Za-z0-9_-]+\/?$/.test(pathname);
  const roleRoutes: Record<UserRole, RegExp> = {
    CUSTOMER: /^(?:\/customer\/(?:dashboard|profile|bookings(?:\/[A-Za-z0-9_-]+)?)|\/events\/[A-Za-z0-9_-]+\/book)\/?$/,
    ORGANIZER: /^\/organizer\/(?:dashboard|profile|bookings|performance|submissions|events(?:\/new|\/[A-Za-z0-9_-]+(?:\/(?:edit|bookings))?)?)\/?$/,
    ADMIN: /^\/admin\/(?:dashboard|organizers|review|customers(?:\/[A-Za-z0-9_-]+)?|bookings(?:\/[A-Za-z0-9_-]+)?|events(?:\/new|\/[A-Za-z0-9_-]+(?:\/edit)?)?)\/?$/,
  };
  if (!publicEvent && !roleRoutes[role].test(pathname)) return null;
  return `${pathname}${destination.search}${destination.hash}`;
}

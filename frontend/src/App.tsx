import { lazy, Suspense } from "react";
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { RoleProtectedRoute } from "./components/auth/RoleProtectedRoute";
import { OrganizerRouteGuard } from "./components/auth/OrganizerRouteGuard";
import ProtectedEventDetails from "./components/auth/ProtectedEventDetails";
import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./hooks/useAuth";
import ForgotPassword from "./pages/auth/ForgotPassword";
import Login from "./pages/auth/Login";
import OrganizerRegister from "./pages/auth/OrganizerRegister";
import Register from "./pages/auth/Register";
import ResetPassword from "./pages/auth/ResetPassword";
const HomePage = lazy(() => import("./pages/events/HomePage"));
import ExploreEventsPage from "./pages/events/ExploreEventsPage";
import EventDetailsPage from "./pages/events/EventDetailsPage";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminEventsPage from "./pages/admin/AdminEventsPage";
import EventFormPage from "./pages/admin/EventFormPage";
import AdminOrganizersPage from "./pages/admin/AdminOrganizersPage";
import AdminReviewEventsPage from "./pages/admin/AdminReviewEventsPage";
import AdminCustomersPage from "./pages/admin/AdminCustomersPage";
import AdminCustomerDetailsPage from "./pages/admin/AdminCustomerDetailsPage";
import AdminBookingsPage from "./pages/admin/AdminBookingsPage";
import AdminBookingDetailsPage from "./pages/admin/AdminBookingDetailsPage";
import AdminReportsPage from "./pages/admin/AdminReportsPage";
import AdminProfilePage from "./pages/admin/AdminProfilePage";
import OrganizerDashboardPage from "./pages/organizer/OrganizerDashboardPage";
import OrganizerEventsPage from "./pages/organizer/OrganizerEventsPage";
import OrganizerBookingsPage from "./pages/organizer/OrganizerBookingsPage";
import OrganizerEventFormPage from "./pages/organizer/OrganizerEventFormPage";
import OrganizerProfilePage from "./pages/organizer/OrganizerProfilePage";
import OrganizerLayout from "./components/organizer/OrganizerLayout";
import OrganizerPerformancePage from "./pages/organizer/OrganizerPerformancePage";
import OrganizerSubmissionsPage from "./pages/organizer/OrganizerSubmissionsPage";
import OrganizerTicketsPage from "./pages/organizer/OrganizerTicketsPage";
import OrganizerEventDetailsPage from "./pages/organizer/OrganizerEventDetailsPage";
import CustomerDashboardPage from "./pages/customer/CustomerDashboardPage";
import BookingsPage from "./pages/customer/BookingsPage";
import BookingDetailsPage from "./pages/customer/BookingDetailsPage";
import CustomerProfilePage from "./pages/customer/CustomerProfilePage";
import EventBookingPage from "./pages/customer/EventBookingPage";
import CustomerLayout from "./components/customer/CustomerLayout";
import type { UserRole } from "./services/authService";

const dashboardPaths: Record<UserRole, string> = { CUSTOMER: "/customer/dashboard", ORGANIZER: "/organizer/dashboard", ADMIN: "/admin/dashboard" };
export function Dashboard({ role }: { role: UserRole }) {
  const { user, logout } = useAuth();
  const title = role === "CUSTOMER" ? "Customer dashboard" : role === "ORGANIZER" ? "Organizer dashboard" : "Admin dashboard";
  return <main className="min-h-screen bg-slate-50"><nav className="flex items-center gap-5 bg-[#101735] px-6 py-4 text-white"><Link to="/" className="mr-auto text-xl font-black">EventSphere</Link><Link to="/events">Browse events</Link>{role === "CUSTOMER" && <Link to="/customer/bookings">My bookings</Link>}<span>{user?.name}</span><button onClick={() => void logout()} className="rounded-lg border border-white/30 px-4 py-2">Log out</button></nav><section className="mx-auto max-w-5xl px-6 py-12"><p className="text-sm font-bold uppercase tracking-widest text-violet-700">{role}</p><h1 className="mt-2 text-3xl font-bold text-[#101735]">{title}</h1>{role === "ORGANIZER" && user?.organizerStatus === "PENDING" ? <p className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">Waiting for Admin Approval. Your application is pending; event creation is available after approval.</p> : role === "ORGANIZER" && user?.organizerStatus === "REJECTED" ? <p role="alert" className="mt-5 rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-950">Your organizer application was rejected. {user.rejectionReason || "Contact support for next steps."}</p> : role === "ORGANIZER" ? <OrganizerDashboardPage /> : <p className="mt-5 text-slate-600">Your EventSphere account is signed in.</p>}</section></main>;
}
function DashboardRedirect() { const { user, loading } = useAuth(); if (loading) return <p role="status" className="p-8 text-center">Loading…</p>; return <Navigate to={user ? dashboardPaths[user.role] : "/login"} replace />; }
function CustomerWorkspaceRoute() { const { user } = useAuth(); return user?.role === "CUSTOMER" ? <CustomerLayout /> : <Outlet />; }
function NotFound() { return <main className="p-10 text-center"><h1 className="text-2xl font-bold">Page not found</h1><Link className="mt-4 inline-block text-violet-700" to="/">Return home</Link></main>; }

export default function App() {
  return <AuthProvider><BrowserRouter><Routes>
    <Route path="/" element={<Suspense fallback={<p role="status" className="p-8 text-center">Loading EventSphere…</p>}><HomePage /></Suspense>} />
    <Route element={<CustomerWorkspaceRoute />}>
      <Route path="/events" element={<ExploreEventsPage />} />
      <Route path="/events/:id/book" element={<ProtectedRoute><RoleProtectedRoute roles={["CUSTOMER"]}><EventBookingPage /></RoleProtectedRoute></ProtectedRoute>} />
      <Route path="/events/:id" element={<ProtectedEventDetails />} />
      <Route path="/customer" element={<ProtectedRoute><RoleProtectedRoute roles={["CUSTOMER"]}><Outlet /></RoleProtectedRoute></ProtectedRoute>}>
        <Route index element={<Navigate to="/customer/dashboard" replace />} />
        <Route path="dashboard" element={<CustomerDashboardPage />} />
        <Route path="profile" element={<CustomerProfilePage />} />
        <Route path="bookings" element={<BookingsPage />} />
        <Route path="bookings/:bookingId" element={<BookingDetailsPage />} />
      </Route>
    </Route>
    <Route path="/login" element={<Login />} />
    <Route path="/register" element={<Register />} />
    <Route path="/organizer/register" element={<OrganizerRegister />} />
    <Route path="/forgot-password" element={<ForgotPassword />} />
    <Route path="/reset-password" element={<ResetPassword />} />
    <Route path="/dashboard" element={<DashboardRedirect />} />
    <Route path="/organizer" element={<OrganizerRouteGuard><OrganizerLayout /></OrganizerRouteGuard>}>
      <Route index element={<Navigate to="/organizer/dashboard" replace />} />
      <Route path="dashboard" element={<OrganizerDashboardPage />} />
      <Route path="bookings" element={<OrganizerBookingsPage />} />
      <Route path="tickets" element={<OrganizerTicketsPage />} />
      <Route path="events" element={<OrganizerEventsPage />} />
      <Route path="events/:eventId/bookings" element={<OrganizerBookingsPage />} />
      <Route path="events/:eventId" element={<OrganizerEventDetailsPage />} />
      <Route path="events/new" element={<OrganizerEventFormPage />} />
      <Route path="events/:id/edit" element={<OrganizerEventFormPage />} />
      <Route path="performance" element={<OrganizerPerformancePage />} />
      <Route path="submissions" element={<OrganizerSubmissionsPage />} />
      <Route path="profile" element={<OrganizerProfilePage />} />
    </Route>
    <Route path="/admin/dashboard" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><AdminDashboardPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/organizers" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><AdminOrganizersPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/review" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><AdminReviewEventsPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/events" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><AdminEventsPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/events/new" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><EventFormPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/events/:id/edit" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><EventFormPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/events/:id" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><EventDetailsPage admin /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/customers" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><AdminCustomersPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/customers/:customerId" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><AdminCustomerDetailsPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/bookings" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><AdminBookingsPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/bookings/:bookingId" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><AdminBookingDetailsPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/reports" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><AdminReportsPage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/admin/profile" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><AdminProfilePage /></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="*" element={<NotFound />} />
  </Routes></BrowserRouter></AuthProvider>;
}

import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import PageFallback from "./components/PageFallback";
import AppShell from "./components/AppShell";
import AuthGuard from "./features/auth/AuthGuard";
import ClinicLayout from "./features/auth/ClinicLayout";
import HomeRedirect from "./features/auth/HomeRedirect";
import PatientListPage from "./features/patients/PatientListPage";
import OwnerOnly from "./features/auth/OwnerOnly";

// The shell and the landing page (patients) load eagerly; every other page is
// its own chunk, fetched on first visit (the PWA precaches them all).
const LoginPage = lazy(() => import("./features/auth/LoginPage"));
const VerifyEmailPage = lazy(() => import("./features/auth/VerifyEmailPage"));
const SetupPage = lazy(() => import("./features/signup/SetupPage"));
const PatientDetailPage = lazy(
  () => import("./features/patients/PatientDetailPage"),
);
const PatientFormPage = lazy(
  () => import("./features/patients/PatientFormPage"),
);
const GeneralsHistoryPage = lazy(
  () => import("./features/patients/GeneralsHistoryPage"),
);
const ConsultationFormPage = lazy(
  () => import("./features/consultations/ConsultationFormPage"),
);
const ConsultationDetailPage = lazy(
  () => import("./features/consultations/ConsultationDetailPage"),
);
const BookingsPage = lazy(() => import("./features/bookings/BookingsPage"));
const InventoryListPage = lazy(
  () => import("./features/inventory/InventoryListPage"),
);
const InventoryFormPage = lazy(
  () => import("./features/inventory/InventoryFormPage"),
);
const FundsPage = lazy(() => import("./features/funds/FundsPage"));
const ExpenseFormPage = lazy(() => import("./features/funds/ExpenseFormPage"));
const CalculatorPage = lazy(
  () => import("./features/rateCalculator/CalculatorPage"),
);
const PeoplePage = lazy(() => import("./features/people/PeoplePage"));
const SettingsPage = lazy(() => import("./features/settings/SettingsPage"));
const AiUsagePage = lazy(() => import("./features/settings/AiUsagePage"));
const StaffListPage = lazy(() => import("./features/staff/StaffListPage"));
const StaffFormPage = lazy(() => import("./features/staff/StaffFormPage"));
const StaffDetailPage = lazy(() => import("./features/staff/StaffDetailPage"));
const LeaveFormPage = lazy(() => import("./features/staff/LeaveFormPage"));
const PayrollPage = lazy(() => import("./features/staff/PayrollPage"));
const AccessPage = lazy(() => import("./features/access/AccessPage"));

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/setup" element={<SetupPage />} />
        <Route
          element={
            <AuthGuard>
              <AppShell />
            </AuthGuard>
          }
        >
          <Route path="/admin" element={<AccessPage />} />
          <Route path="/:clinicSlug" element={<ClinicLayout />}>
            <Route index element={<Navigate to="patients" replace />} />
            <Route path="patients" element={<PatientListPage />} />
            <Route path="patients/new" element={<PatientFormPage />} />
            <Route path="patients/:id" element={<PatientDetailPage />} />
            <Route path="patients/:id/edit" element={<PatientFormPage />} />
            <Route
              path="patients/:id/generals"
              element={<GeneralsHistoryPage />}
            />
            <Route
              path="patients/:patientId/consultations/new"
              element={<ConsultationFormPage />}
            />
            <Route
              path="patients/:patientId/consultations/:cid"
              element={<ConsultationDetailPage />}
            />
            <Route
              path="patients/:patientId/consultations/:cid/edit"
              element={<ConsultationFormPage />}
            />
            <Route path="bookings" element={<BookingsPage />} />
            <Route path="inventory" element={<InventoryListPage />} />
            <Route path="inventory/new" element={<InventoryFormPage />} />
            <Route path="inventory/:id/edit" element={<InventoryFormPage />} />
            <Route path="funds" element={<FundsPage />} />
            <Route path="funds/expenses/new" element={<ExpenseFormPage />} />
            <Route
              path="funds/expenses/:id/edit"
              element={<ExpenseFormPage />}
            />
            <Route path="calculator" element={<CalculatorPage />} />
            <Route
              path="people"
              element={
                <OwnerOnly>
                  <PeoplePage />
                </OwnerOnly>
              }
            />
            <Route
              path="staff"
              element={
                <OwnerOnly>
                  <StaffListPage />
                </OwnerOnly>
              }
            />
            <Route
              path="staff/payroll"
              element={
                <OwnerOnly>
                  <PayrollPage />
                </OwnerOnly>
              }
            />
            <Route
              path="staff/new"
              element={
                <OwnerOnly>
                  <StaffFormPage />
                </OwnerOnly>
              }
            />
            <Route
              path="staff/:id/edit"
              element={
                <OwnerOnly>
                  <StaffFormPage />
                </OwnerOnly>
              }
            />
            <Route
              path="staff/:id"
              element={
                <OwnerOnly>
                  <StaffDetailPage />
                </OwnerOnly>
              }
            />
            <Route
              path="staff/:id/leaves/new"
              element={
                <OwnerOnly>
                  <LeaveFormPage />
                </OwnerOnly>
              }
            />
            <Route
              path="staff/:id/leaves/:leaveId/edit"
              element={
                <OwnerOnly>
                  <LeaveFormPage />
                </OwnerOnly>
              }
            />
            <Route
              path="settings"
              element={
                <OwnerOnly>
                  <SettingsPage />
                </OwnerOnly>
              }
            />
            <Route
              path="settings/ai-usage"
              element={
                <OwnerOnly>
                  <AiUsagePage />
                </OwnerOnly>
              }
            />
          </Route>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="*" element={<HomeRedirect />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

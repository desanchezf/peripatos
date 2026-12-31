import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { APP_BASE, APP_ID } from "./app.config";
import { AlertsPage } from "./apps/AlertsPage";
import { AccountPage } from "./apps/AccountPage";
import { NotificationsPage } from "./apps/NotificationsPage";
import { AppShell } from "./apps/AppShell";
import { AssistantPage } from "./apps/Assistant";
import { NotFound } from "./apps/peripatos/NotFound";
import { SECTIONS } from "./apps/peripatos/sections";
import { Loading } from "./apps/peripatos/ui";
import { AuthCallback } from "./auth/Callback";
import { RequireAuth } from "./auth/RequireAuth";
import "./apps/peripatos/styles/index.css";

// Cada vista se descarga al visitarla: los visores de PDF y EPUB pesan mucho
const DashboardPage = lazy(() => import("./apps/peripatos/dashboard/DashboardPage"));
const ReadingsPage = lazy(() => import("./apps/peripatos/readings/ReadingsPage"));
const ReaderPage = lazy(() => import("./apps/peripatos/readings/ReaderPage"));
const MaterialEditor = lazy(() => import("./apps/peripatos/manage/MaterialEditor"));
const MaterialUpload = lazy(() => import("./apps/peripatos/manage/MaterialUpload"));
const QuizzesPage = lazy(() => import("./apps/peripatos/quizzes/QuizzesPage"));
const QuizPage = lazy(() => import("./apps/peripatos/quizzes/QuizPage"));
const QuizEditor = lazy(() => import("./apps/peripatos/manage/QuizEditor"));
const LabsPage = lazy(() => import("./apps/peripatos/labs/LabsPage"));
const LabPage = lazy(() => import("./apps/peripatos/labs/LabPage"));
const LabEditor = lazy(() => import("./apps/peripatos/manage/LabEditor"));
const RoadmapPage = lazy(() => import("./apps/peripatos/roadmap/RoadmapPage"));
const TrainingEditor = lazy(() => import("./apps/peripatos/manage/TrainingEditor"));
const GeneratePage = lazy(() => import("./apps/peripatos/manage/GeneratePage"));
const NoticesPage = lazy(() => import("./apps/peripatos/manage/NoticesPage"));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route
          path={APP_BASE}
          element={
            <RequireAuth>
              <AppShell app={APP_ID} sections={SECTIONS} />
            </RequireAuth>
          }
        >
          <Route index element={<Page view={<DashboardPage />} />} />
          <Route path="asistente" element={<AssistantPage />} />
          <Route path="avisos" element={<div className="nt-page nt-page-wide"><AlertsPage subtitle="Lecturas paradas, cuestionarios por repetir y formaciones con fecha." /></div>} />
          <Route path="notificaciones" element={<div className="nt-page nt-page-wide"><NotificationsPage /></div>} />
          <Route path="cuenta" element={<div className="nt-page nt-page-wide"><AccountPage /></div>} />
          <Route path="readings" element={<Page view={<ReadingsPage />} />} />
          <Route path="readings/new" element={<Page view={<MaterialUpload />} />} />
          <Route path="readings/:id" element={<Page view={<ReaderPage />} />} />
          <Route path="readings/:id/edit" element={<Page view={<MaterialEditor />} />} />
          <Route path="quizzes" element={<Page view={<QuizzesPage />} />} />
          <Route path="quizzes/generate" element={<Page view={<GeneratePage kind="quiz" />} />} />
          <Route path="quizzes/new" element={<Page view={<QuizEditor />} />} />
          <Route path="quizzes/:id" element={<Page view={<QuizPage />} />} />
          <Route path="quizzes/:id/edit" element={<Page view={<QuizEditor />} />} />
          <Route path="labs" element={<Page view={<LabsPage />} />} />
          <Route path="labs/generate" element={<Page view={<GeneratePage kind="lab" />} />} />
          <Route path="labs/new" element={<Page view={<LabEditor />} />} />
          <Route path="labs/:id" element={<Page view={<LabPage />} />} />
          <Route path="labs/:id/edit" element={<Page view={<LabEditor />} />} />
          <Route path="roadmap/generate" element={<Page view={<GeneratePage kind="training" />} />} />
          <Route path="roadmap/new" element={<Page view={<TrainingEditor />} />} />
          <Route path="roadmap/:id?" element={<Page view={<RoadmapPage />} />} />
          <Route path="roadmap/:id/edit" element={<Page view={<TrainingEditor />} />} />
          <Route path="notices" element={<Page view={<NoticesPage />} />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="*" element={<Navigate to={APP_BASE} replace />} />
      </Routes>
    </QueryClientProvider>
  );
}

function Page({ view }: { view: React.ReactNode }) {
  return <Suspense fallback={<Loading />}>{view}</Suspense>;
}

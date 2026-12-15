import { useEffect, useState } from 'react';
import type { AuthUser, ExaminationRecord, StudentExamResult } from '@shared/types';
import { ChangePasswordModal } from '@/components/ChangePasswordModal';
import { TopNav, type AppPage } from '@/components/TopNav';
import { api, setStoredToken } from '@/lib/api';
import { AdminDashboard } from '@/pages/AdminDashboard';
import { LoginPage } from '@/pages/LoginPage';
import { StatementPage } from '@/pages/StatementPage';
import { StudentDashboard } from '@/pages/StudentDashboard';

const DEMO_USER: AuthUser = {
  id: 0,
  username: 'DEMO001',
  role: 'student',
  studentId: 0,
  rollNumber: 'DEMO001',
  fullName: 'AARAV VIKRAM DESHMUKH (DEMO)',
  mustChangePassword: false,
};

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  // Student / Demo data state
  const [examinations, setExaminations] = useState<ExaminationRecord[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<number>(1);
  const [examResult, setExamResult] = useState<StudentExamResult | null>(null);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [resultsError, setResultsError] = useState<string | null>(null);

  // Check session on initial load
  useEffect(() => {
    api.auth
      .me()
      .then(({ user: authedUser }) => {
        setUser(authedUser);
        setActivePage(authedUser.role === 'admin' ? 'admin' : 'dashboard');
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, []);

  // Load examinations when a real student signs in
  useEffect(() => {
    if (!user || isDemo || user.role !== 'student') return;
    api.student
      .examinations()
      .then((res) => {
        setExaminations(res.examinations);
        if (res.examinations.length > 0) {
          setSelectedExamId(res.examinations[0]!.id);
        }
      })
      .catch((err) => {
        setResultsError(err instanceof Error ? err.message : 'Unable to load examinations.');
      });
  }, [user, isDemo]);

  // Load examination results when exam selection changes (real student or demo)
  useEffect(() => {
    if (!user) return;
    if (user.role !== 'student') return;

    if (isDemo) {
      const code = selectedExamId === 2 ? 'MS2' : 'MS1';
      setResultsLoading(true);
      setResultsError(null);
      api.demo
        .results(code)
        .then((res) => {
          setExaminations(res.examinations);
          setExamResult(res.result);
        })
        .catch((err) => {
          setResultsError(err instanceof Error ? err.message : 'Unable to load demo data.');
        })
        .finally(() => setResultsLoading(false));
      return;
    }

    if (!selectedExamId) return;
    setResultsLoading(true);
    setResultsError(null);
    api.student
      .results(selectedExamId)
      .then((res) => {
        setExamResult(res);
      })
      .catch((err) => {
        setResultsError(err instanceof Error ? err.message : 'Unable to load examination marks.');
      })
      .finally(() => setResultsLoading(false));
  }, [user, isDemo, selectedExamId]);

  const handleLoginSuccess = (authedUser: AuthUser) => {
    setIsDemo(false);
    setExamResult(null);
    setUser(authedUser);
    setActivePage(authedUser.role === 'admin' ? 'admin' : 'dashboard');
  };

  const handleEnterDemo = () => {
    setStoredToken(null);
    setIsDemo(true);
    setUser(DEMO_USER);
    setSelectedExamId(1);
    setActivePage('dashboard');
  };

  const handleLogout = async () => {
    if (!isDemo) {
      await api.auth.logout().catch(() => {});
    }
    setIsDemo(false);
    setUser(null);
    setExamResult(null);
    setExaminations([]);
    setActivePage('dashboard');
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="h-8 w-8 mx-auto rounded-full border-2 border-slate-900 border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-slate-500">Loading KITS Result Desk...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} onEnterDemo={handleEnterDemo} />;
  }

  const safePage: AppPage = user.role === 'admin' ? 'admin' : activePage === 'admin' ? 'dashboard' : activePage;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <TopNav
        user={user}
        isDemo={isDemo}
        activePage={safePage}
        onNavigate={(page) => {
          if (page === 'admin' && user.role !== 'admin') return;
          setActivePage(page);
        }}
        onOpenChangePassword={() => setChangePasswordOpen(true)}
        onLogout={handleLogout}
      />

      <div className="flex-1">
        {user.role === 'admin' && safePage === 'admin' ? (
          <AdminDashboard />
        ) : safePage === 'statement' ? (
          <StatementPage
            examinations={examinations}
            selectedExamId={selectedExamId}
            onSelectExam={setSelectedExamId}
            result={examResult}
            onBackToDashboard={() => setActivePage('dashboard')}
          />
        ) : (
          <StudentDashboard
            examinations={examinations}
            selectedExamId={selectedExamId}
            onSelectExam={setSelectedExamId}
            result={examResult}
            loading={resultsLoading}
            error={resultsError}
            onOpenStatement={() => setActivePage('statement')}
          />
        )}
      </div>

      <footer className="no-print border-t border-slate-200 bg-white px-4 py-4 text-center text-xs text-slate-500">
        KITS Result Desk • B.Tech CSE (AI &amp; ML), First Year • Student-developed portal, not an officially authorized KITS or RTMNU service.
      </footer>

      {!isDemo && (
        <ChangePasswordModal open={changePasswordOpen} onClose={() => setChangePasswordOpen(false)} />
      )}
    </div>
  );
}
export default App;

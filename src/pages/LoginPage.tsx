import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  PlayCircle,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { AuthUser } from '@shared/types';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { api } from '@/lib/api';

interface LoginPageProps {
  onLoginSuccess: (user: AuthUser) => void;
  onEnterDemo: () => void;
}

export function LoginPage({ onLoginSuccess, onEnterDemo }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'forgot'>('login');

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Forgot password state
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [localDevCode, setLocalDevCode] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (!identifier.trim() || !password) {
      setLoginError('Please enter both your Roll Number and password.');
      return;
    }

    setLoading(true);
    try {
      const { user } = await api.auth.login(identifier.trim(), password);
      onLoginSuccess(user);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(null);
    setLocalDevCode(null);
    setResetLoading(true);
    try {
      const res = await api.auth.forgotPassword(resetIdentifier.trim(), resetEmail.trim());
      setResetSuccess(res.message);
      if (res.localVerificationCode) {
        setLocalDevCode(res.localVerificationCode);
      }
      setResetStep('verify');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Unable to initiate password reset.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleCompleteReset = async (e: FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(null);
    setResetLoading(true);
    try {
      const res = await api.auth.resetPassword(resetIdentifier.trim(), verificationCode.trim(), newPassword);
      setResetSuccess(res.message);
      setIdentifier(resetIdentifier.trim().toUpperCase());
      setPassword('');
      setTimeout(() => {
        setMode('login');
        setResetStep('request');
      }, 1500);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <div className="flex-1 flex items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Identity Panel */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
                <GraduationCap className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">KITS Result Desk</h1>
                <p className="text-sm font-medium text-blue-600">Your marks. One place.</p>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 leading-snug">
                Personal Examination Results Portal
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">
                Sign in with your student roll number and password to view Mid Semester 1 and Mid Semester 2 marks, check pending or absent statuses, and print your personal statement.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                  <Lock className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  Private by Design
                </div>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Each student only accesses their own academic record. No class-wide marks or public rankings.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Accurate Totals
                </div>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Pending and Absent subjects are tracked separately and never converted to zero.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white/80 p-4 text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-800">
                B.Tech Computer Science and Engineering (AI &amp; ML) — First Year
              </p>
              <p>
                Kavikulguru Institute of Technology and Science (KITS), Ramtek • Rashtrasant Tukadoji Maharaj Nagpur University (RTMNU)
              </p>
            </div>
          </div>

          {/* Right Auth Card */}
          <div className="lg:col-span-6">
            <Card className="mx-auto w-full max-w-md border-slate-200 shadow-sm">
              {mode === 'login' ? (
                <>
                  <CardHeader className="border-b border-slate-100 pb-4">
                    <CardTitle className="text-lg">Sign in to your account</CardTitle>
                    <CardDescription>
                      Enter your student roll number and password to continue.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-5">
                    <form onSubmit={handleLogin} className="space-y-4" noValidate>
                      {loginError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
                        >
                          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{loginError}</span>
                        </div>
                      )}

                      <div>
                        <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Student Roll Number
                        </label>
                        <Input
                          id="login-identifier"
                          type="text"
                          placeholder="e.g. CS26052"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          autoComplete="username"
                          className="font-mono-tabular uppercase placeholder:normal-case placeholder:font-sans"
                          required
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setMode('forgot');
                              setResetError(null);
                              setResetSuccess(null);
                            }}
                            className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <Input
                            id="login-password"
                            type={showPassword ? 'text' : 'password'}
                            placeholder="Enter your password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="current-password"
                            className="pr-10"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <Button type="submit" className="w-full" size="lg" disabled={loading}>
                        <UserCheck className="h-4 w-4" aria-hidden="true" />
                        {loading ? 'Signing in...' : 'Sign In'}
                      </Button>
                    </form>

                    <div className="mt-5 border-t border-slate-100 pt-4 space-y-3">
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        onClick={onEnterDemo}
                      >
                        <PlayCircle className="h-4 w-4 text-blue-600" aria-hidden="true" />
                        Try Interactive Demo (Fictional Sample)
                      </Button>
                      <p className="text-[11px] text-center text-slate-500 leading-relaxed">
                        Demo mode displays fictional sample marks only. Real student records require individual authentication.
                      </p>
                    </div>
                  </CardContent>
                </>
              ) : (
                <>
                  <CardHeader className="border-b border-slate-100 pb-4">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setResetStep('request');
                        setResetError(null);
                        setResetSuccess(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2 w-fit cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Back to sign in
                    </button>
                    <CardTitle className="text-lg">Reset your password</CardTitle>
                    <CardDescription>
                      {resetStep === 'request'
                        ? 'Verify your roll number and registered college email.'
                        : 'Enter the verification code and choose a new password.'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-5">
                    {resetError && (
                      <div
                        role="alert"
                        className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{resetError}</span>
                      </div>
                    )}
                    {resetSuccess && (
                      <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                        <div>
                          <p>{resetSuccess}</p>
                          {localDevCode && (
                            <p className="mt-1 font-mono-tabular">
                              Verification Code: <strong>{localDevCode}</strong>
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {resetStep === 'request' ? (
                      <form onSubmit={handleRequestReset} className="space-y-4">
                        <div>
                          <label htmlFor="fp-roll" className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Roll Number
                          </label>
                          <Input
                            id="fp-roll"
                            placeholder="e.g. CS26052"
                            value={resetIdentifier}
                            onChange={(e) => setResetIdentifier(e.target.value)}
                            className="font-mono-tabular uppercase"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="fp-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Registered Email
                          </label>
                          <Input
                            id="fp-email"
                            type="email"
                            placeholder="cs26052@kits.edu.in"
                            value={resetEmail}
                            onChange={(e) => setResetEmail(e.target.value)}
                            required
                          />
                        </div>
                        <Button type="submit" variant="primary" className="w-full" disabled={resetLoading}>
                          {resetLoading ? 'Verifying...' : 'Request Verification Code'}
                        </Button>
                      </form>
                    ) : (
                      <form onSubmit={handleCompleteReset} className="space-y-4">
                        <div>
                          <label htmlFor="fp-code" className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Verification Code
                          </label>
                          <Input
                            id="fp-code"
                            placeholder="8-character code"
                            value={verificationCode}
                            onChange={(e) => setVerificationCode(e.target.value)}
                            className="font-mono-tabular uppercase"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="fp-newpass" className="block text-xs font-semibold text-slate-700 mb-1.5">
                            New Password (8+ characters)
                          </label>
                          <Input
                            id="fp-newpass"
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            minLength={8}
                            required
                          />
                        </div>
                        <Button type="submit" variant="primary" className="w-full" disabled={resetLoading}>
                          {resetLoading ? 'Resetting...' : 'Reset Password'}
                        </Button>
                      </form>
                    )}
                  </CardContent>
                </>
              )}
            </Card>
          </div>
        </div>
      </div>

      <footer className="border-t border-slate-200 bg-white px-4 py-4 text-center text-xs text-slate-500">
        KITS Result Desk is a student-developed academic portal and is not an officially authorized KITS or RTMNU service.
      </footer>
    </div>
  );
}

import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Info,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ExaminationRecord, StudentExamResult } from '@shared/types';
import { MarkStatusBadge } from '@/components/MarkStatusBadge';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/primitives';
import { cn, getInitials } from '@/lib/utils';

interface StudentDashboardProps {
  examinations: ExaminationRecord[];
  selectedExamId: number;
  onSelectExam: (examId: number) => void;
  result: StudentExamResult | null;
  loading: boolean;
  error: string | null;
  onOpenStatement: () => void;
}

export function StudentDashboard({
  examinations,
  selectedExamId,
  onSelectExam,
  result,
  loading,
  error,
  onOpenStatement,
}: StudentDashboardProps) {
  const numericChartData =
    result?.marks
      .filter((m) => m.status === 'AVAILABLE' && m.marksObtained !== null)
      .map((m) => ({
        subjectCode: m.subjectCode,
        subjectName: m.subjectName,
        marks: m.marksObtained as number,
        maximumMarks: m.maximumMarks,
      })) ?? [];

  const nonNumericSubjects =
    result?.marks.filter((m) => m.status !== 'AVAILABLE') ?? [];

  const statusConfig = (() => {
    if (!result) return null;
    switch (result.summary.resultStatusCode) {
      case 'ALL_AVAILABLE':
        return {
          container: 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
          icon: CheckCircle2,
          iconColor: 'text-emerald-600',
        };
      case 'ABSENT_IN_SUBJECTS':
        return {
          container: 'border-red-200 bg-red-50/70 text-red-950',
          icon: XCircle,
          iconColor: 'text-red-600',
        };
      case 'PARTIALLY_UPDATED':
        return {
          container: 'border-amber-200 bg-amber-50/70 text-amber-950',
          icon: AlertTriangle,
          iconColor: 'text-amber-600',
        };
      default:
        return {
          container: 'border-slate-200 bg-slate-100/80 text-slate-900',
          icon: Clock,
          iconColor: 'text-slate-600',
        };
    }
  })();

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
      {/* Student Identity Card */}
      {result && (
        <Card className="overflow-hidden border-slate-200">
          <div className="bg-slate-900 px-5 py-5 sm:px-6 text-white">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-600/20 border border-blue-400/30 text-lg font-bold tracking-tight text-white">
                  {getInitials(result.student.fullName)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white truncate">
                      {result.student.fullName}
                    </h1>
                    <span className="inline-flex items-center rounded-md bg-white/10 px-2.5 py-0.5 font-mono-tabular text-xs font-semibold text-blue-200 ring-1 ring-inset ring-white/15">
                      {result.student.rollNumber}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <GraduationCap className="h-3.5 w-3.5 text-blue-300" aria-hidden="true" />
                      {result.student.programme} • {result.student.academicLevel}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-blue-300" aria-hidden="true" />
                      {result.student.institution} ({result.student.university})
                    </span>
                  </div>
                </div>
              </div>

              <Button
                variant="outline"
                onClick={onOpenStatement}
                className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white shrink-0"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                Marks Statement / PDF
              </Button>
            </div>
          </div>

          {/* Examination Selector Tabs */}
          <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <BookOpen className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Select Examination Record</span>
              </div>
              <div
                role="tablist"
                aria-label="Examinations"
                className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
              >
                {examinations.map((exam) => {
                  const isActive = exam.id === selectedExamId;
                  return (
                    <button
                      key={exam.id}
                      role="tab"
                      type="button"
                      aria-selected={isActive}
                      onClick={() => onSelectExam(exam.id)}
                      className={cn(
                        'rounded-lg px-4 py-2 text-sm font-semibold transition-all cursor-pointer',
                        isActive
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      )}
                    >
                      {exam.examinationName}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {loading && !result && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
      )}

      {result && (
        <>
          {/* Result Status Banner */}
          {statusConfig && (
            <div
              className={cn(
                'flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border px-4 py-3.5',
                statusConfig.container
              )}
            >
              <div className="flex items-start gap-3">
                <statusConfig.icon
                  className={cn('h-5 w-5 shrink-0 mt-0.5', statusConfig.iconColor)}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold">{result.summary.resultStatusLabel}</p>
                  <p className="text-xs opacity-90 mt-0.5">{result.summary.resultStatusDescription}</p>
                </div>
              </div>
              <Badge variant="neutral" className="self-start sm:self-center shrink-0">
                {result.examination.examinationName}
              </Badge>
            </div>
          )}

          {/* Performance Summary Cards */}
          <section aria-label="Performance Summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Total Marks
                  </span>
                  <Award
                    className={cn(
                      'h-4 w-4',
                      result.summary.isComplete ? 'text-emerald-600' : 'text-slate-400'
                    )}
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-2.5 flex items-baseline gap-1.5">
                  {result.summary.isComplete && result.summary.finalTotal !== null ? (
                    <>
                      <span className="font-mono-tabular text-2xl font-bold text-slate-900">
                        {result.summary.finalTotal}
                      </span>
                      <span className="font-mono-tabular text-sm text-slate-500">
                        / {result.summary.totalMaxMarks}
                      </span>
                    </>
                  ) : (
                    <span className="text-lg font-semibold text-slate-700">Not available</span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {result.summary.isComplete
                    ? 'All 5 subjects finalized'
                    : 'Requires all 5 numerical marks'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Available Subtotal
                  </span>
                  <BarChart3 className="h-4 w-4 text-blue-600" aria-hidden="true" />
                </div>
                <div className="mt-2.5 flex items-baseline gap-1.5">
                  {result.summary.availableCount > 0 ? (
                    <>
                      <span className="font-mono-tabular text-2xl font-bold text-slate-900">
                        {result.summary.availableSubtotal}
                      </span>
                      <span className="font-mono-tabular text-sm text-slate-500">
                        / {result.summary.availableMaxMarks}
                      </span>
                    </>
                  ) : (
                    <span className="font-mono-tabular text-2xl font-bold text-slate-400">—</span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Sum of entered subjects only
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Marks Entered
                  </span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                </div>
                <div className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="font-mono-tabular text-2xl font-bold text-slate-900">
                    {result.summary.availableCount}
                  </span>
                  <span className="font-mono-tabular text-sm text-slate-500">
                    / {result.summary.totalSubjects} subjects
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Numerical scores (0–20)
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Pending / Absent
                  </span>
                  <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                </div>
                <div className="mt-2.5 flex items-center gap-3">
                  <div>
                    <span
                      className={cn(
                        'font-mono-tabular text-2xl font-bold',
                        result.summary.pendingCount > 0 ? 'text-amber-600' : 'text-slate-900'
                      )}
                    >
                      {result.summary.pendingCount}
                    </span>
                    <span className="ml-1 text-xs text-slate-500">Pending</span>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div>
                    <span
                      className={cn(
                        'font-mono-tabular text-2xl font-bold',
                        result.summary.absentCount > 0 ? 'text-red-600' : 'text-slate-900'
                      )}
                    >
                      {result.summary.absentCount}
                    </span>
                    <span className="ml-1 text-xs text-slate-500">Absent</span>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Never counted as zero
                </p>
              </CardContent>
            </Card>
          </section>

          {/* Subject Marks & Performance Chart Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Subject Marks Table / Mobile Cards */}
            <Card className="lg:col-span-7">
              <CardHeader className="border-b border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle>Subject-wise Marks</CardTitle>
                    <CardDescription>
                      {result.examination.examinationName} • Maximum 20 marks per subject
                    </CardDescription>
                  </div>
                  <Badge variant="blue" className="font-mono-tabular">
                    {result.examination.examinationCode}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {/* Desktop & Tablet Table */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 pl-6 pr-3">Subject</th>
                        <th className="py-3 px-3 text-right">Marks</th>
                        <th className="py-3 px-3 text-right">Maximum</th>
                        <th className="py-3 pl-3 pr-6 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {result.marks.map((item) => (
                        <tr key={item.subjectId} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3.5 pl-6 pr-3">
                            <div className="font-medium text-slate-900">{item.subjectName}</div>
                            <div className="font-mono-tabular text-xs text-slate-500">{item.subjectCode}</div>
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-slate-900">
                            {item.status === 'AVAILABLE' && item.marksObtained !== null
                              ? item.marksObtained
                              : '—'}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-500">
                            {item.maximumMarks}
                          </td>
                          <td className="py-3.5 pl-3 pr-6 text-right">
                            <MarkStatusBadge status={item.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50/90 font-semibold text-sm">
                        <td className="py-3.5 pl-6 pr-3 text-slate-900">
                          {result.summary.isComplete ? 'Official Examination Total' : 'Available Marks Subtotal'}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-900">
                          {result.summary.isComplete && result.summary.finalTotal !== null
                            ? result.summary.finalTotal
                            : result.summary.availableCount > 0
                              ? result.summary.availableSubtotal
                              : '—'}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-600">
                          {result.summary.isComplete
                            ? result.summary.totalMaxMarks
                            : result.summary.availableCount > 0
                              ? result.summary.availableMaxMarks
                              : result.summary.totalMaxMarks}
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right text-xs font-medium text-slate-600">
                          {result.summary.isComplete
                            ? 'Complete'
                            : 'Total Not Available'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Mobile Cards (Zero Horizontal Overflow) */}
                <div className="sm:hidden divide-y divide-slate-100">
                  {result.marks.map((item) => (
                    <div key={item.subjectId} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-slate-900 truncate">{item.subjectName}</p>
                        <p className="font-mono-tabular text-xs text-slate-500 mt-0.5">
                          {item.subjectCode} • Max {item.maximumMarks}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="font-mono-tabular text-base font-bold text-slate-900">
                          {item.status === 'AVAILABLE' && item.marksObtained !== null
                            ? `${item.marksObtained}/${item.maximumMarks}`
                            : '—'}
                        </span>
                        <MarkStatusBadge status={item.status} />
                      </div>
                    </div>
                  ))}
                  <div className="bg-slate-50 p-4 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      {result.summary.isComplete ? 'Final Total' : 'Available Subtotal'}
                    </span>
                    <span className="font-mono-tabular text-sm font-bold text-slate-900">
                      {result.summary.isComplete && result.summary.finalTotal !== null
                        ? `${result.summary.finalTotal}/${result.summary.totalMaxMarks}`
                        : result.summary.availableCount > 0
                          ? `${result.summary.availableSubtotal}/${result.summary.availableMaxMarks} (Total N/A)`
                          : 'Not available'}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Performance Chart (Numerical Marks Only) */}
            <Card className="lg:col-span-5 flex flex-col">
              <CardHeader className="border-b border-slate-100">
                <CardTitle>Subject Performance</CardTitle>
                <CardDescription>
                  Plots numerical marks only; Pending and Absent subjects are excluded from bars.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between pt-5 space-y-4">
                {numericChartData.length > 0 ? (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={numericChartData}
                        margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="subjectCode"
                          tick={{ fill: '#475569', fontSize: 12, fontWeight: 600 }}
                          axisLine={{ stroke: '#cbd5e1' }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 20]}
                          ticks={[0, 5, 10, 15, 20]}
                          tick={{ fill: '#64748b', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: '#f1f5f9' }}
                          contentStyle={{
                            borderRadius: '0.5rem',
                            border: '1px solid #e2e8f0',
                            fontSize: '12px',
                          }}
                          formatter={(value: number) => [`${value} / 20`, 'Marks Obtained']}
                          labelFormatter={(label: string) => {
                            const match = numericChartData.find((d) => d.subjectCode === label);
                            return match ? `${match.subjectName} (${label})` : label;
                          }}
                        />
                        <Bar dataKey="marks" radius={[6, 6, 0, 0]} maxBarSize={44}>
                          {numericChartData.map((entry) => (
                            <Cell
                              key={entry.subjectCode}
                              fill={entry.marks >= 14 ? '#0f172a' : entry.marks >= 8 ? '#2563eb' : '#64748b'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                    <BarChart3 className="h-8 w-8 text-slate-400 mb-2" aria-hidden="true" />
                    <p className="text-sm font-medium text-slate-700">No numerical marks to chart yet</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Pending and Absent subjects are not plotted as zero.
                    </p>
                  </div>
                )}

                {nonNumericSubjects.length > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Excluded from Chart (Non-numerical Status)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {nonNumericSubjects.map((sub) => (
                        <div
                          key={sub.subjectId}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs"
                        >
                          <span className="font-mono-tabular font-semibold text-slate-800">
                            {sub.subjectCode}
                          </span>
                          <span
                            className={cn(
                              'font-medium',
                              sub.status === 'ABSENT' ? 'text-red-600' : 'text-amber-700'
                            )}
                          >
                            {sub.status === 'ABSENT' ? 'Absent' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Disclaimer */}
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
            <Info className="h-4 w-4 shrink-0 text-slate-400 mt-0.5" aria-hidden="true" />
            <p>
              <strong>Student Reference Notice:</strong> KITS Result Desk is a student-developed portal. The marks displayed here are not officially verified by Kavikulguru Institute of Technology and Science (KITS), Ramtek or Rashtrasant Tukadoji Maharaj Nagpur University (RTMNU).
            </p>
          </div>
        </>
      )}
    </main>
  );
}

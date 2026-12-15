import type { ExamCalculationSummary, MarkStatus, ResultStatusCode, SubjectMarkItem } from './types';

/**
 * Pure marks calculation engine enforcing strict academic rules:
 * - Numerical marks (including 0) count as AVAILABLE.
 * - PENDING is never treated as 0.
 * - ABSENT is never treated as 0.
 * - Official finalTotal is calculated ONLY when every subject has a numerical mark.
 */
export function calculateExamSummary(marks: SubjectMarkItem[]): ExamCalculationSummary {
  const totalSubjects = marks.length;
  const totalMaxMarks = marks.reduce((sum, item) => sum + item.maximumMarks, 0);

  let availableCount = 0;
  let pendingCount = 0;
  let absentCount = 0;
  let availableSubtotal = 0;
  let availableMaxMarks = 0;

  for (const item of marks) {
    if (item.status === 'AVAILABLE' && item.marksObtained !== null) {
      availableCount += 1;
      availableSubtotal += item.marksObtained;
      availableMaxMarks += item.maximumMarks;
    } else if (item.status === 'ABSENT') {
      absentCount += 1;
    } else {
      pendingCount += 1;
    }
  }

  const isComplete = totalSubjects > 0 && availableCount === totalSubjects && pendingCount === 0 && absentCount === 0;
  const finalTotal = isComplete ? availableSubtotal : null;

  let resultStatusCode: ResultStatusCode;
  let resultStatusLabel: string;
  let resultStatusDescription: string;

  if (isComplete) {
    resultStatusCode = 'ALL_AVAILABLE';
    resultStatusLabel = 'All marks available';
    resultStatusDescription = `All ${totalSubjects} subject marks have been entered. Total score is ${finalTotal}/${totalMaxMarks}.`;
  } else if (absentCount > 0) {
    resultStatusCode = 'ABSENT_IN_SUBJECTS';
    resultStatusLabel = 'Absent in one or more subjects';
    resultStatusDescription =
      availableCount > 0
        ? `Marked absent in ${absentCount} subject${absentCount > 1 ? 's' : ''}${pendingCount > 0 ? ` with ${pendingCount} pending` : ''}. Available subtotal covers ${availableCount} of ${totalSubjects} subjects.`
        : `Marked absent in ${absentCount} subject${absentCount > 1 ? 's' : ''}${pendingCount > 0 ? ` and ${pendingCount} pending` : ''}. Final total is not available.`;
  } else if (availableCount === 0) {
    resultStatusCode = 'ALL_PENDING';
    resultStatusLabel = 'Marks pending';
    resultStatusDescription = 'Marks for this examination have not yet been published.';
  } else {
    resultStatusCode = 'PARTIALLY_UPDATED';
    resultStatusLabel = 'Results partially updated';
    resultStatusDescription = `${availableCount} of ${totalSubjects} subjects have marks available (${availableSubtotal}/${availableMaxMarks}). Final total out of ${totalMaxMarks} will be available once all subjects are updated.`;
  }

  return {
    totalSubjects,
    availableCount,
    pendingCount,
    absentCount,
    availableSubtotal,
    availableMaxMarks,
    totalMaxMarks,
    finalTotal,
    isComplete,
    resultStatusCode,
    resultStatusLabel,
    resultStatusDescription,
  };
}

export function formatMarkDisplay(status: MarkStatus, marksObtained: number | null, maximumMarks = 20): string {
  if (status === 'AVAILABLE' && marksObtained !== null) {
    return `${marksObtained}/${maximumMarks}`;
  }
  if (status === 'ABSENT') {
    return 'Absent';
  }
  return 'Pending';
}

export function formatAuditValue(status: MarkStatus, marksObtained: number | null): string {
  if (status === 'AVAILABLE' && marksObtained !== null) {
    return String(marksObtained);
  }
  return status;
}

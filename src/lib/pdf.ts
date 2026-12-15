import { jsPDF } from 'jspdf';
import { formatMarkDisplay } from '@shared/calculations';
import type { StudentExamResult } from '@shared/types';

export function generateMarksStatementPdf(result: StudentExamResult): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  let y = 18;

  // Deep Navy Header Band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('KITS RESULT DESK', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text('Your marks. One place.', margin, 20);
  doc.text(
    'Kavikulguru Institute of Technology and Science (KITS), Ramtek • RTMNU',
    margin,
    26
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('PERSONAL MARKS STATEMENT', pageWidth - margin, 15, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(result.examination.examinationName.toUpperCase(), pageWidth - margin, 21, {
    align: 'right',
  });

  y = 46;
  doc.setTextColor(15, 23, 42);
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 34, 2, 2, 'FD');

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('STUDENT NAME', margin + 5, y + 7);
  doc.text('ROLL NUMBER', margin + 115, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(result.student.fullName, margin + 5, y + 13);
  doc.text(result.student.rollNumber, margin + 115, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('PROGRAMME', margin + 5, y + 22);
  doc.text('EXAMINATION', margin + 115, y + 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${result.student.programme} (${result.student.academicLevel})`, margin + 5, y + 28);
  doc.text(`${result.examination.examinationName} (${result.examination.academicYear})`, margin + 115, y + 28);

  y += 44;

  // Table header
  const colCodeX = margin + 4;
  const colSubjectX = margin + 26;
  const colMarksX = margin + 124;
  const colMaxX = margin + 146;
  const colStatusX = margin + 174;

  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, pageWidth - margin * 2, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('CODE', colCodeX, y + 6);
  doc.text('SUBJECT', colSubjectX, y + 6);
  doc.text('MARKS', colMarksX, y + 6, { align: 'right' });
  doc.text('MAX', colMaxX, y + 6, { align: 'right' });
  doc.text('STATUS', colStatusX, y + 6, { align: 'right' });

  y += 9;

  result.marks.forEach((item, index) => {
    const rowHeight = 10;
    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, pageWidth - margin * 2, rowHeight, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(item.subjectCode, colCodeX, y + 6.5);

    doc.setFont('helvetica', 'normal');
    doc.text(item.subjectName, colSubjectX, y + 6.5);

    const marksText =
      item.status === 'AVAILABLE' && item.marksObtained !== null
        ? String(item.marksObtained)
        : '—';
    doc.setFont('helvetica', 'bold');
    doc.text(marksText, colMarksX, y + 6.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(String(item.maximumMarks), colMaxX, y + 6.5, { align: 'right' });

    if (item.status === 'AVAILABLE') {
      doc.setTextColor(22, 163, 74);
    } else if (item.status === 'ABSENT') {
      doc.setTextColor(220, 38, 38);
    } else {
      doc.setTextColor(217, 119, 6);
    }
    doc.setFont('helvetica', 'bold');
    doc.text(
      item.status === 'AVAILABLE' ? 'Available' : item.status === 'ABSENT' ? 'Absent' : 'Pending',
      colStatusX,
      y + 6.5,
      { align: 'right' }
    );

    y += rowHeight;
  });

  y += 8;

  // Summary box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 34, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Examination Summary', margin + 5, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);

  if (result.summary.isComplete && result.summary.finalTotal !== null) {
    doc.text(
      `Final Total: ${result.summary.finalTotal} / ${result.summary.totalMaxMarks}`,
      margin + 5,
      y + 16
    );
  } else {
    doc.text('Final Total: Not available (incomplete subject marks)', margin + 5, y + 16);
  }

  doc.text(
    `Available Subtotal: ${result.summary.availableSubtotal} / ${result.summary.availableMaxMarks} (${result.summary.availableCount} of ${result.summary.totalSubjects} subjects entered)`,
    margin + 5,
    y + 22
  );
  doc.text(`Result Status: ${result.summary.resultStatusLabel}`, margin + 5, y + 28);

  const incompleteItems = result.marks.filter((m) => m.status !== 'AVAILABLE');
  if (incompleteItems.length > 0) {
    y += 42;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Incomplete / Non-numerical Subjects:', margin, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    for (const item of incompleteItems) {
      doc.text(
        `• ${item.subjectCode} (${item.subjectName}): ${formatMarkDisplay(item.status, item.marksObtained, item.maximumMarks)}`,
        margin + 3,
        y
      );
      y += 5;
    }
  }

  // Footer
  const footerY = 274;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY - 6, pageWidth - margin, footerY - 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Generated on ${new Date(result.generatedAt).toLocaleString('en-IN')}`,
    margin,
    footerY
  );
  doc.text(
    'Disclaimer: Student-developed portal for personal academic tracking. Not an official KITS or RTMNU document.',
    margin,
    footerY + 4.5
  );

  doc.save(`KITS_Result_Desk_${result.student.rollNumber}_${result.examination.examinationCode}.pdf`);
}

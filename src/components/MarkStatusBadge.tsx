import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { MarkStatus } from '@shared/types';
import { Badge } from '@/components/ui/primitives';

export function MarkStatusBadge({ status }: { status: MarkStatus }) {
  if (status === 'AVAILABLE') {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Available
      </Badge>
    );
  }
  if (status === 'ABSENT') {
    return (
      <Badge variant="danger">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Absent
      </Badge>
    );
  }
  return (
    <Badge variant="warning">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      Pending
    </Badge>
  );
}

import { LoaderCircle } from 'lucide-react';

export default function Loading() {
  return (
    <div className="empty" role="status">
      <LoaderCircle className="spin" size={24} /> Loading your workspace…
    </div>
  );
}

import { BookOpen } from 'lucide-react';
import Link from 'next/link';

export function Brand({ href = '/', inverse = false }: { href?: string; inverse?: boolean }) {
  return (
    <Link className={'brand' + (inverse ? ' inverse' : '')} href={href}>
      <span className="brand-icon">
        <BookOpen size={20} strokeWidth={2.35} />
      </span>
      <span>
        StudyForge<span className="brand-dot">.</span>
      </span>
    </Link>
  );
}

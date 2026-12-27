import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { requireAccount } from '@/lib/queries';
import { AddMaterial } from '@/components/add-material';

export const metadata: Metadata = { title: 'Add material' };

export default async function NewMaterial() {
  const user = await requireAccount();
  return (
    <div className="narrow">
      <Link className="back-link" href="/library">
        <ArrowLeft size={16} /> Library
      </Link>
      <div className="page-heading">
        <div>
          <h1>Add material</h1>
          <p>Start with a PDF or a set of notes.</p>
        </div>
      </div>
      <AddMaterial userId={user.id} />
    </div>
  );
}

import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { configured, supabaseKey, supabaseUrl } from '../config';

export async function database() {
  if (!configured) throw new Error('Supabase is not configured.');
  const jar = await cookies();
  return createServerClient(supabaseUrl!, supabaseKey!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try {
          for (const { name, value, options } of values) jar.set(name, value, options);
        } catch {
          /* Server Components rely on the proxy for refresh. */
        }
      },
    },
  });
}

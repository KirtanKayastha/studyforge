import { createBrowserClient } from '@supabase/ssr';
import { supabaseKey, supabaseUrl } from '../config';

export function browserDatabase() {
  return createBrowserClient(supabaseUrl!, supabaseKey!);
}

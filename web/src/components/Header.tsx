import { getUser } from '@/lib/supabase/server';
import HeaderNav from './HeaderNav';

export default async function Header() {
  let authenticated = false;
  try {
    const { user } = await getUser();
    authenticated = Boolean(user);
  } catch {
    authenticated = false;
  }
  return <HeaderNav authenticated={authenticated} />;
}

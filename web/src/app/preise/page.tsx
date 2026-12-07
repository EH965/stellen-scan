import { redirect } from 'next/navigation';

// Die Preise stehen auf der Startseite.
export default function PricingPage() {
  redirect('/#preise');
}

import { redirect } from 'next/navigation';

// Die FAQ steht auf der Startseite unter den Preisen.
export default function FaqPage() {
  redirect('/#faq');
}

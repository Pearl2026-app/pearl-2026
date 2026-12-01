import { redirect } from 'next/navigation';

// Pearl Stories was taken off the site (1 Dec); old links go to the home page, where the oyster story now plays.
export default function PearlStories() {
  redirect('/');
}

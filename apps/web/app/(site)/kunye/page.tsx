import type { Metadata } from 'next';
import { YasalMetin } from '../../../components/yasal-metin';

export const metadata: Metadata = { title: 'Rengarenksite · Künye' };

export default function Page() {
  return <YasalMetin textKey="kunye" />;
}

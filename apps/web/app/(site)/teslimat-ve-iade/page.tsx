import type { Metadata } from 'next';
import { YasalMetin } from '../../../components/yasal-metin';

export const metadata: Metadata = { title: 'Rengarenksite · Teslimat ve iade şartları' };

export default function Page() {
  return <YasalMetin textKey="teslimat_iade" />;
}

import type { Metadata } from 'next';
import { YasalMetin } from '../../../components/yasal-metin';

export const metadata: Metadata = { title: 'Rengarenksite · KVKK aydınlatma metni' };

export default function Page() {
  return <YasalMetin textKey="kvkk_aydinlatma" />;
}

import { redirect } from 'next/navigation';

/** "Gizlilik politikası" adresi (iyzico web sitesi ölçütü): KVKK aydınlatma metni gizlilik politikasıdır */
export default function Page() {
  redirect('/kvkk');
}

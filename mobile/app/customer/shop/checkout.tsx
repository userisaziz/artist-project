import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckoutScreen } from '../../../src/components/shop/CheckoutScreen';
import { useAddressBook } from '../../../src/hooks/addresses/addresses';

export default function Checkout() {
  const router = useRouter();
  const { buy } = useLocalSearchParams<{ buy?: string }>(); // "Buy now" on a product: just that one
  const addressBook = useAddressBook();
  return (
    <CheckoutScreen
      addressBook={addressBook}
      buyProductId={buy || undefined}
      onPlaced={(orders) => router.replace({ pathname: '/customer/shop/placed', params: { codes: orders.map((o) => o.code).join(',') } })}
    />
  );
}

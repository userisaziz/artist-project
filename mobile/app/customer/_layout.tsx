import { Stack } from 'expo-router';
import { useTheme } from '../../src/core/theme/theme-provider';
import { BookingFlowProvider } from '../../src/context/bookings/flow-context';
import { CartProvider } from '../../src/context/shop/cart-context';
import { CityProvider } from '../../src/context/directory/city-context';

// Customer area. Guarded at the root (role === 'customer'), so anything mounted here is customer-only.
// The tabs sit at the bottom of this stack; the storefront and the booking flow are pushed above them.
export default function CustomerLayout() {
  const theme = useTheme();
  return (
    <BookingFlowProvider>
      <CartProvider>
      <CityProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }} />
      </CityProvider>
      </CartProvider>
    </BookingFlowProvider>
  );
}

// A crash in this area stays here, with Try again and Go home (CLAUDE.md §8).
export { RouteErrorBoundary as ErrorBoundary } from '../../src/components/common/RouteErrorBoundary';

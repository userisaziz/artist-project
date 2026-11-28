import { Stack } from 'expo-router';

// No index route in this group: tell the stack where an unauthenticated user lands.
export const unstable_settings = { initialRouteName: 'welcome' };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}

// A crash in this area stays here, with Try again and Go home (CLAUDE.md §8).
export { RouteErrorBoundary as ErrorBoundary } from '../../src/components/common/RouteErrorBoundary';

import { Stack } from 'expo-router';
import { useTheme } from '../../../src/core/theme/theme-provider';

// Intro → Profile → Location → Portfolio (optional) → Identity. The artist layout guards the whole group; steps
// navigate with push (forward) and dismissTo (back), so a resumed step can still go back.
export default function OnboardingLayout() {
  const theme = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.canvas } }} />;
}

// A crash in this area stays here, with Try again and Go home (CLAUDE.md §8).
export { RouteErrorBoundary as ErrorBoundary } from '../../../src/components/common/RouteErrorBoundary';

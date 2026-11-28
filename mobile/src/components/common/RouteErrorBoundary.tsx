import { View } from 'react-native';
import { router } from 'expo-router';
import type { ErrorBoundaryProps } from 'expo-router';
import { AppText } from './AppText';
import { AppButton } from './AppButton';
import { useTheme } from '../../core/theme/theme-provider';

interface RouteErrorBoundaryProps extends ErrorBoundaryProps {
  /** Offer "Go home" (back to `/`, which forwards to the signed-in area's start). Off for the root, whose
   *  boundary may render with no navigator under it. */
  home?: boolean;
}

/**
 * The fallback every route-group layout exports as its `ErrorBoundary` (CLAUDE.md §8): a crash in one area stays in
 * that area, with Try again (re-render the group) and a way out to the start. A group layout re-exports it:
 * `export { RouteErrorBoundary as ErrorBoundary }`. May render outside ThemeProvider (the
 * root's does); useTheme() then falls back to the light theme via the context default.
 */
export function RouteErrorBoundary({ error, retry, home = true }: RouteErrorBoundaryProps) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', gap: theme.spacing.lg, padding: theme.spacing.lg, backgroundColor: theme.colors.background }}>
      <AppText variant="title" style={{ color: theme.colors.textPrimary, textAlign: 'center' }}>Something went wrong</AppText>
      {/* Metro's console is on a desk, not in the hand holding the phone, so in development the reason goes on
          the screen too and a crash can be read where it happened. Production keeps the generic line. */}
      {__DEV__ && error?.message ? (
        <AppText variant="caption" numberOfLines={6} style={{ color: theme.colors.textMuted, textAlign: 'center' }}>{error.message}</AppText>
      ) : null}
      <View style={{ gap: theme.spacing.sm }}>
        <AppButton label="Try again" onPress={() => { void retry(); }} />
        {home ? <AppButton label="Go home" variant="secondary" onPress={() => router.replace('/')} /> : null}
      </View>
    </View>
  );
}


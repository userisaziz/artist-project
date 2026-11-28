import Constants from 'expo-constants';

/** "Version 1.0.0" from the app config, for Profile; null when the config isn't readable (web, some tests). */
export function appVersionLabel(): string | null {
  const version = Constants.expoConfig?.version;
  return version ? `Version ${version}` : null;
}

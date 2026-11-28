import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../core/theme/theme-provider';

/** The butterfly line mark over In review's headline; decorative, so hidden from screen readers. */
export function ReviewMark() {
  const theme = useTheme();
  return (
    <Svg
      width={56}
      height={36}
      viewBox="0 0 28 18"
      fill="none"
      stroke={theme.colors.accent}
      strokeWidth={1.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ alignSelf: 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d="M14 9C10 3 3 1 2 5s5 7 12 4zM14 9c4-6 11-8 12-4s-5 7-12 4z" />
      <Path d="M13 10l-3 7M15 10l3 7" />
    </Svg>
  );
}

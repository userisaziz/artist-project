import { Share } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { ShareButton } from '../../components/common/ShareButton';
import { shareMessage } from '../../utils/common/share-link';
import * as toastModule from '../../core/toast/toast';

const share = jest.spyOn(Share, 'share');
const toast = jest.spyOn(toastModule, 'toast');

beforeEach(() => {
  share.mockReset();
  toast.mockClear();
});

it('opens the share sheet with the name, the brand and a link into the app', async () => {
  share.mockResolvedValue({ action: 'sharedAction' });
  const message = shareMessage('Ayesha Mehendi Art', '/customer/artist/a1');
  await render(<ThemeProvider><ShareButton label="Share Ayesha Mehendi Art" message={message} /></ThemeProvider>);

  await fireEvent.press(screen.getByRole('button', { name: 'Share Ayesha Mehendi Art' }));
  expect(share).toHaveBeenCalledWith({ message });
  expect(message).toMatch(/^Ayesha Mehendi Art on GetReady\nartcircle:\/\/customer\/artist\/a1$/);
});

it('says so when the share sheet can’t open', async () => {
  share.mockRejectedValue(new Error('No activity'));
  await render(<ThemeProvider><ShareButton label="Share this post" message="x" /></ThemeProvider>);

  await fireEvent.press(screen.getByRole('button', { name: 'Share this post' }));
  await waitFor(() => expect(toast).toHaveBeenCalledWith('error', 'Couldn’t open sharing', expect.any(String)));
});

import { Share } from 'react-native';
import { artistProfileLink, shareArtistProfile } from '../../utils/common/share';
import { currentToast, dismissToast } from '../../core/toast/toast';

afterEach(() => { jest.restoreAllMocks(); dismissToast(); });

it('links to the storefront through the app scheme', () => {
  expect(artistProfileLink('a1', 'artcircle')).toBe('artcircle://customer/artist/a1');
});

it('shares the business name with a link to the storefront', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
  await shareArtistProfile('a1', 'Ayesha Mehendi Art');
  expect(share).toHaveBeenCalledWith(expect.objectContaining({
    title: 'Ayesha Mehendi Art',
    message: expect.stringMatching(/^Ayesha Mehendi Art on .+: [a-z]+:\/\/customer\/artist\/a1$/),
  }));
  expect(currentToast()).toBeNull();
});

it('says so when the share sheet cannot open', async () => {
  jest.spyOn(Share, 'share').mockRejectedValue(new Error('Sharing is unavailable'));
  await shareArtistProfile('a1', 'Ayesha Mehendi Art');
  expect(currentToast()).toMatchObject({ tone: 'error', title: 'Couldn’t share your profile' });
});

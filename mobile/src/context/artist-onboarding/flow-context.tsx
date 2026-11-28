import { createContext, useContext } from 'react';

/**
 * `editing` starts the onboarding steps at Profile: "Edit and resubmit" on a rejection (moving the artist from In review
 * back into onboarding), or Me → Edit profile on an approved profile (which stays live until the first save reopens it
 * as a draft). `cancelEditing` leaves before that save: back to In review, or back to Me with the profile still live.
 * `returnTo` is where the `/artist` hub sends a live artist who cancelled (Me), instead of Home.
 */
export interface ArtistFlow {
  editing: boolean;
  startEditing: () => void;
  cancelEditing: () => void;
  returnTo: string | null;
}

export const ArtistFlowContext = createContext<ArtistFlow>({ editing: false, startEditing: () => {}, cancelEditing: () => {}, returnTo: null });

export function useArtistFlow(): ArtistFlow {
  return useContext(ArtistFlowContext);
}

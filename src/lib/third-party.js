// The third-party rules: what a developer owes to employers, clients and others is theirs to state, so the baseline
// carries none. One heading marks them, in the overlay's third-party.md and in the brief that install renders.
export const THIRD_PARTY_HEADING = '## Third-party rules';
/** Whether a brief carries them. @param {string} text */
export const hasThirdPartyRules = (text) => ('\n' + text.replaceAll('\r\n', '\n')).includes('\n' + THIRD_PARTY_HEADING + '\n');
/** What install says of a brief without them. */
export const NO_THIRD_PARTY = 'NOTE    no third-party rules in the brief: mhw does not know what you owe to employers and clients;'
  + ' write them in third-party.md, beside your profile.json';
/** Opens a NOTE about the profile's own files; install shows these without --verbose. */
export const PROFILE_NOTE = 'NOTE    your profile: ';

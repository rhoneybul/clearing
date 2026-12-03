import { Platform } from 'react-native';

/**
 * Modelling (moving, adding and changing anything in a plan) is on the web
 * only (the owner's note on the prototype): the phone apps show the
 * dashboard and the insights, and say where to change them.
 */
export const canModel = Platform.OS === 'web';

export const WEB_ONLY_LINE = 'Change your plan on the web, at clearing.fohm.io.';

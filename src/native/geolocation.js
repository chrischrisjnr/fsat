import { registerPlugin } from '@capacitor/core';

/**
 * @capacitor-community/background-geolocation keeps delivering fixes with the
 * screen locked (iOS "location" background mode; Android foreground service),
 * which is what lets a story start while the phone is in a pocket.
 */
export const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

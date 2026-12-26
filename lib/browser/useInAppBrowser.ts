'use client';

import { useEffect, useState } from 'react';
import { isInAppBrowser } from './inApp';

/** False on the server and first render, so hydration matches. */
export function useInAppBrowser(): boolean {
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isInAppBrowser(window.navigator.userAgent)), []);
  return inApp;
}

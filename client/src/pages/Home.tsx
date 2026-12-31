import { useEffect, useState, useCallback, useRef, memo } from 'react';
import { AppWindow, WINDOW_IDS, preloadAllWindows } from '@/components/AppWindow';
import { Desktop } from '@/components/Desktop';
import { useWindowState } from '@/lib/windowContext';
import { Screensaver } from '@/components/Screensaver';
import { useScreensaver } from '@/lib/screensaverContext';

const Windows = memo(function Windows() {
  const { windowStates } = useWindowState();
  useEffect(preloadAllWindows, []);

  return (
    <>
      {WINDOW_IDS.filter((id) => windowStates[id].isOpen).map((id) => (
        <AppWindow key={id} id={id} />
      ))}
    </>
  );
});

const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'dblclick', 'touchstart'] as const;

export default function Home() {
  const [isScreensaverActive, setIsScreensaverActive] = useState(false);
  const { timeout } = useScreensaver();
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const resetTimer = useCallback(() => {
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setIsScreensaverActive(true), timeout * 1000);
  }, [timeout]);

  const handleActivity = useCallback((e: Event) => {
    if (isScreensaverActive) {
      if (e.type === 'dblclick' || e.type === 'keydown') {
        setIsScreensaverActive(false);
        resetTimer();
      }
    } else {
      resetTimer();
    }
  }, [isScreensaverActive, resetTimer]);

  useEffect(() => {
    ACTIVITY_EVENTS.forEach((type) => window.addEventListener(type, handleActivity, { passive: true }));
    resetTimer();
    return () => {
      clearTimeout(idleTimer.current);
      ACTIVITY_EVENTS.forEach((type) => window.removeEventListener(type, handleActivity));
    };
  }, [handleActivity, resetTimer]);

  return (
    <div className="h-screen w-screen overflow-hidden">
      <Desktop />
      <Windows />
      {isScreensaverActive && <Screensaver onActivity={handleActivity} />}
    </div>
  );
}

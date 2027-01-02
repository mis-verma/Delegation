import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { onPopupStep } from './useCloseOnBack';

const historyIndex = (): number => (window.history.state as { idx?: number } | null)?.idx ?? 0;

export const canGoBack = (): boolean => historyIndex() > 0;

interface GoBackOptions {
  replace?: boolean;
}

export const useGoBack = (fallback: string, { replace = false }: GoBackOptions = {}) => {
  const navigate = useNavigate();
  return useCallback(() => {
    if (canGoBack()) void navigate(-1);
    else void navigate(fallback, { replace, viewTransition: true });
  }, [navigate, fallback, replace]);
};

const SETTLE_MS = 500;

/**
 * Waits until this page, with no popup over it, is the current step in history. A blocked Back moves the browser away and
 * then returns it, and a closing popup takes its own step back. Anything asked or opened in between takes the wrong step.
 */
export const historySettled = async (pathname: string) => {
  const until = performance.now() + SETTLE_MS;
  while ((window.location.pathname !== pathname || onPopupStep()) && performance.now() < until) {
    await new Promise((resolve) => window.setTimeout(resolve, 10));
  }
};

import { useCallback, useLayoutEffect, useRef } from 'react';
import {
  createSearchParams,
  useSearchParams as useRouterSearchParams,
  type SetURLSearchParams,
} from 'react-router';

/**
 * react-router's `useSearchParams`, with one fix: a functional update (`setParams((current) => …)`)
 * starts from the newest address. The router's own setter hands it the params of the last render, so
 * two updates before the page re-renders (a filter, then another, on a slow phone) lose the first:
 * `?show=busy` → off → «visa» gave `?show=busy&team=visa`. Use this one everywhere (ESLint enforces
 * it); it takes and returns the same things.
 */
export function useSearchParams(): [URLSearchParams, SetURLSearchParams] {
  const [params, setRouterParams] = useRouterSearchParams();
  // The newest params: the address once rendered, or what this page last asked for, if newer.
  const latest = useRef(params);
  useLayoutEffect(() => {
    latest.current = params;
  }, [params]);

  const setParams = useCallback<SetURLSearchParams>(
    (next, options) => {
      const value = createSearchParams(
        typeof next === 'function' ? next(new URLSearchParams(latest.current)) : next,
      );
      latest.current = value;
      setRouterParams(value, options);
    },
    [setRouterParams],
  );
  return [params, setParams];
}

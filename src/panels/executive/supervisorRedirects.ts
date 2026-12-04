import type { LoaderFunctionArgs, RouteObject } from 'react-router';

/**
 * The supervisor panel is retired: the executive panel does its work. Its old addresses (links in
 * tasks, messages, bookmarks, and `casePath` of the case pages the executive panel shares) open the
 * same page there. The mapping loads only when one of them is opened.
 */
export const supervisorRedirects: RouteObject[] = [
  {
    path: 'supervisor/*',
    loader: async (args: LoaderFunctionArgs) =>
      (await import('./supervisorMoved')).supervisorMoved(args),
  },
];

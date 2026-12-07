import { sileo, type SileoOptions } from 'sileo';

/**
 * App-wide toast helper, backed by sileo (the gooey pill that springs open).
 *
 * Call sites keep the shape `toast.error('Message', { description })`:
 * - with a description, the message is the title and the description opens
 *   out of the pill below it;
 * - without one, the pill shows a short state word and the message opens
 *   out as the description, so every toast gets the expand animation.
 */
type Extra = Pick<SileoOptions, 'description' | 'duration' | 'button'>;

const STATE_TITLE = {
  success: 'Done',
  error: 'Something went wrong',
  warning: 'Heads up',
  info: 'Note',
} as const;

const show =
  (kind: keyof typeof STATE_TITLE) =>
  (message: string, extra?: Extra) =>
    sileo[kind](
      extra?.description
        ? { title: message, ...extra }
        : { title: STATE_TITLE[kind], ...extra, description: message },
    );

export const toast = {
  success: show('success'),
  error: show('error'),
  warning: show('warning'),
  info: show('info'),
  /** Loading → success/error from one promise; returns the original promise. */
  promise: sileo.promise,
};

import { createContext, useContext } from 'react';
import type { MessageTagContext, MessageTagRenderer } from './extensions';

export interface MessageTagEnvironment {
  readonly renderers: readonly MessageTagRenderer[];
  readonly context: Omit<MessageTagContext, 'role'>;
  readonly rawInputLabel?: string;
}

export const MessageTagEnvironmentContext = createContext<MessageTagEnvironment>({ renderers: [], context: {} });

export function useMessageTagEnvironment(): MessageTagEnvironment {
  return useContext(MessageTagEnvironmentContext);
}

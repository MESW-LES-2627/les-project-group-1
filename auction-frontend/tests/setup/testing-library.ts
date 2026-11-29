import { afterEach, expect, mock } from 'bun:test';
import * as matchers from '@testing-library/jest-dom/matchers';
import { cleanup } from '@testing-library/react';

// Adds matchers like toBeInTheDocument() and cleans the screen after each test.
expect.extend(matchers);
afterEach(cleanup);


//Global socket.io-client mock.
//Runs BEFORE any test file, so AuctionApp (which calls io() at import time)

const handlers: Record<string, (...args: any[]) => void> = {};

const socket = {
  id: 'abc123def',
  connected: false,
  auth: {},
  on: mock((event: string, cb: (...args: any[]) => void) => {
    handlers[event] = cb;
  }),
  off: mock((event: string) => {
    delete handlers[event];
  }),
  emit: mock(),
  connect: mock(),
  disconnect: mock(),
};

mock.module('socket.io-client', () => ({ io: () => socket }));

export { socket, handlers };
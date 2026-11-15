import { initializeStorage } from './storage';

if (initializeStorage()) void import('./composition/application');

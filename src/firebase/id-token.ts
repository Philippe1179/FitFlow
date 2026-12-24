'use client';

import { initializeFirebase } from '@/firebase';

/** Proves to server actions who is calling. Undefined when signed out. */
export const getIdToken = async () => initializeFirebase().auth.currentUser?.getIdToken();

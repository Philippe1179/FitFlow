import { act, render, screen } from '@testing-library/react';
import { useContext } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import CardioPage from '@/app/cardio/page';
import { AppContext, AppProvider } from '@/contexts/AppContext';
import { FirebaseProvider } from '@/firebase/provider';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  profile: vi.fn(),
  signIn: (_user: { uid: string } | null) => {},
}));

vi.mock('next/navigation', () => {
  const router = { replace: mocks.replace };
  return { useRouter: () => router };
});
vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  onAuthStateChanged: (_auth: unknown, onUser: typeof mocks.signIn) => {
    mocks.signIn = onUser;
    return () => {};
  },
}));
vi.mock('@/firebase', async () => ({
  ...(await vi.importActual<object>('@/firebase/provider')),
  initializeFirebase: () => ({}),
}));
vi.mock('@/firebase/firestore/user-profile', () => ({ getUserProfile: mocks.profile }));
vi.mock('@/firebase/firestore/unfinished-workouts', () => ({ getUnfinishedWorkouts: async () => ({}) }));
vi.mock('@/firebase/firestore/workout-plan', () => ({ getWorkoutPlans: async () => [] }));
vi.mock('@/firebase/firestore/completed-workouts', () => ({ getCompletedWorkouts: async () => [] }));
vi.mock('@/firebase/firestore/personal-records', () => ({ getPersonalRecords: async () => [] }));
vi.mock('@/firebase/firestore/body-weight', () => ({ getBodyWeightEntries: async () => [] }));
vi.mock('@/firebase/firestore/cardio-log', () => ({ getCardioLogEntries: async () => [] }));
vi.mock('@/firebase/firestore/hiit-workouts', () => ({ getHiitWorkouts: async () => [] }));
vi.mock('@/components/CardioView', () => ({ default: () => <p>Cardio page</p> }));

const Status = () => <p>{useContext(AppContext).isLoading ? 'loading' : 'loaded'}</p>;
const services = { firebaseApp: {}, firestore: {}, auth: {} } as any;
const none = { firebaseApp: null, firestore: null, auth: null };
const app = (props: typeof none) => (
  <FirebaseProvider {...props}>
    <AppProvider>
      <CardioPage />
      <Status />
    </AppProvider>
  </FirebaseProvider>
);

/** Opens the page the way a reload does: Firebase starts first, then the user is known. */
const reload = async (user: { uid: string } | null) => {
  const view = render(app(none));
  await act(async () => view.rerender(app(services)));
  await act(async () => mocks.signIn(user));
};

beforeEach(() => {
  mocks.replace.mockClear();
  mocks.profile.mockReset();
});

it('stays on the page after a reload', async () => {
  mocks.profile.mockResolvedValue({ age: 30 });
  await reload({ uid: 'u' });
  expect(screen.getByText('Cardio page')).toBeTruthy();
  expect(mocks.replace).not.toHaveBeenCalled();
});

it('sends new users to set up their profile, and signed-out ones to log in', async () => {
  mocks.profile.mockResolvedValue(null);
  await reload({ uid: 'u' });
  expect(mocks.replace.mock.calls).toEqual([['/onboarding']]);
  await act(async () => mocks.signIn(null));
  expect(mocks.replace).toHaveBeenLastCalledWith('/login');
});

it('finishes loading when someone signs out before their data arrives', async () => {
  mocks.profile.mockReturnValue(new Promise((resolve) => setTimeout(() => resolve({ age: 30 }), 50)));
  await reload({ uid: 'u' });
  await act(async () => mocks.signIn(null));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 80)));
  expect(screen.getByText('loaded')).toBeTruthy();
});

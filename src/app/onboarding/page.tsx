'use client';

import OnboardingForm from '@/components/OnboardingForm';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useContext, useEffect } from 'react';
import { AppContext } from '@/contexts/AppContext';
import LoginPrompt from '@/components/LoginPrompt';

export default function OnboardingPage() {
  const { user, loading } = useUser();
  const { userProfile, isLoading } = useContext(AppContext);
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [user, loading, router]);
  
  // The form reads the profile once, when it first appears, so wait for it.
  if (loading || (user && isLoading)) {
    return (
      <div className="container mx-auto max-w-2xl p-4 py-8 md:p-6 text-center">
        Loading...
      </div>
    );
  }

  if (!user) {
    return <LoginPrompt />;
  }

  return (
    <div className="container mx-auto max-w-2xl p-4 py-8 md:p-6">
      <div className="space-y-2 text-center mb-8">
        <h1 className="text-3xl font-bold tracking-tighter sm:text-4xl">
          {userProfile ? 'Your Profile' : 'Welcome to FitFlow'}
        </h1>
        <p className="text-muted-foreground">
          {userProfile
            ? 'Update your details, or use them to create a new plan.'
            : "Let's set up your profile to create a personalized workout plan."}
        </p>
      </div>
      <OnboardingForm />
    </div>
  );
}
